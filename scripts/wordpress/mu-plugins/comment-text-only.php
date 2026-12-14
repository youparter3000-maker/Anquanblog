<?php
/**
 * Text-only reader comments for this staging fixture.
 * Post content and media uploads are not filtered here.
 */

const PFN_COMMENT_OUTBOUND_LOG = "/home/ubuntu/.local/share/provisional-field-notes/wordpress/comment-outbound.log";

function pfn_comment_outbound(string $event): void
{
    $dir = dirname(PFN_COMMENT_OUTBOUND_LOG);
    if (!is_dir($dir)) {
        mkdir($dir, 0700, true);
    }
    file_put_contents(PFN_COMMENT_OUTBOUND_LOG, gmdate("c") . " " . $event . "\n", FILE_APPEND);
    chmod(PFN_COMMENT_OUTBOUND_LOG, 0600);
}

function pfn_comment_to_plain_text(string $content): string
{
    $text = wp_unslash($content);
    $text = preg_replace('#<\s*(script|style)\b[^>]*>.*?<\s*/\s*\1\s*>#is', '', $text) ?? $text;
    $text = preg_replace('#<\s*(script|style|img|svg|picture|source|object|embed|iframe|video|audio|form|input|textarea)\b[^>]*/?\s*>#is', '', $text) ?? $text;
    $text = wp_strip_all_tags($text);
    $text = preg_replace('#data:\s*image/[^\s]+#i', '', $text) ?? $text;
    return wp_slash(trim($text));
}

add_filter("pre_comment_content", "pfn_comment_to_plain_text", 0);
add_filter("pre_comment_content", "pfn_comment_to_plain_text", 100);

function pfn_comment_ancestors_public(WP_Comment $comment): bool
{
    $parentId = (int) $comment->comment_parent;
    $guard = 0;
    while ($parentId > 0 && $guard < 20) {
        $parent = get_comment($parentId);
        if (!$parent instanceof WP_Comment || $parent->comment_approved !== "1") {
            return false;
        }
        $parentId = (int) $parent->comment_parent;
        $guard++;
    }
    return true;
}

add_filter("comments_array", static function ($comments) {
    if (!is_array($comments)) {
        return $comments;
    }
    return array_values(array_filter($comments, static function ($comment) {
        return $comment instanceof WP_Comment
            && $comment->comment_approved === "1"
            && pfn_comment_ancestors_public($comment);
    }));
});

add_filter("rest_prepare_comment", static function ($response, $comment, $request) {
    if (current_user_can("moderate_comments")) {
        return $response;
    }
    $single = $request instanceof WP_REST_Request && !empty($request["id"]);
    if ($single && (!$comment instanceof WP_Comment || $comment->comment_approved !== "1" || !pfn_comment_ancestors_public($comment))) {
        return new WP_Error("rest_cannot_read", "Sorry, you are not allowed to read this comment.", ["status" => 401]);
    }
    return $response;
}, 10, 3);

add_filter("comment_text", static function ($text) {
    $text = preg_replace('#<img\b[^>]*>#i', "", (string) $text) ?? (string) $text;
    $text = preg_replace('#<iframe\b[^>]*>.*?</iframe>#is', "", $text) ?? $text;
    return $text;
}, 50);

add_action("init", static function () {
    remove_filter("comment_text", "convert_smilies", 20);
});

add_filter("pings_open", static function () {
    return false;
});

add_filter("xmlrpc_methods", static function ($methods) {
    unset($methods["pingback.ping"], $methods["pingback.extensions.getPingbacks"]);
    return $methods;
});

add_filter("pre_comment_approved", static function ($approved) {
    if (1 === $approved || "1" === $approved) {
        return 0;
    }
    return $approved;
}, 99);

add_filter("pre_option_show_avatars", static function () {
    return "0";
});
add_filter("pre_option_comments_notify", static function () {
    return "0";
});
add_filter("pre_option_moderation_notify", static function () {
    return "0";
});

add_filter("pre_wp_mail", static function () {
    pfn_comment_outbound("mail");
    return false;
});

add_filter("pre_http_request", static function ($pre, $args, $url) {
    unset($args);
    $host = strtolower((string) parse_url((string) $url, PHP_URL_HOST));
    $blocked = $host === "gravatar.com"
        || $host === "pingomatic.com"
        || $host === "rpc.pingomatic.com"
        || str_ends_with($host, ".gravatar.com");
    if ($blocked) {
        pfn_comment_outbound("http " . $host);
        return new WP_Error("pfn_comment_outbound_blocked", "blocked");
    }
    return $pre;
}, 10, 3);

<?php
/**
 * Feasibility policy: a media file may be written only for a published post
 * with an empty password. Delete this file to remove the policy.
 * It does not intercept reads of files already in the document root.
 */

function pfn_public_media_parent_id(): int
{
    foreach (["post_id", "post"] as $key) {
        if (!isset($_REQUEST[$key]) || !is_scalar($_REQUEST[$key]) || $_REQUEST[$key] === "") {
            continue;
        }
        return (int) $_REQUEST[$key];
    }
    return 0;
}

function pfn_public_media_refusal(): ?string
{
    if (!is_user_logged_in() || !current_user_can("upload_files")) {
        return "upload_files is required";
    }
    $parent = get_post(pfn_public_media_parent_id());
    if (!$parent instanceof WP_Post || $parent->post_type === "attachment" || $parent->post_type === "revision") {
        return "A file can be added only to a published post.";
    }
    if ($parent->post_status !== "publish") {
        return "A file can be added only to a published post.";
    }
    if ((string) $parent->post_password !== "") {
        return "A file can be added only to a published post without a password.";
    }
    if (!current_user_can("edit_post", $parent->ID)) {
        return "You cannot attach a file to this post.";
    }
    return null;
}

function pfn_public_media_prefilter(array $file): array
{
    $refusal = pfn_public_media_refusal();
    if ($refusal !== null) {
        $file["error"] = $refusal;
    }
    return $file;
}

function pfn_public_media_is_policy_message(string $message): bool
{
    return in_array($message, [
        "upload_files is required",
        "A file can be added only to a published post.",
        "A file can be added only to a published post without a password.",
        "You cannot attach a file to this post.",
    ], true);
}

add_filter("wp_handle_upload_prefilter", "pfn_public_media_prefilter");
add_filter("wp_handle_sideload_prefilter", "pfn_public_media_prefilter");
add_filter("wp_upload_bits", static function ($bits) {
    if (!is_array($bits)) {
        return $bits;
    }
    $refusal = pfn_public_media_refusal();
    return $refusal === null ? $bits : $refusal;
});

add_filter("rest_request_after_callbacks", static function ($response, $handler, $request) {
    unset($handler, $request);
    if (!is_wp_error($response)) {
        return $response;
    }
    if (!in_array($response->get_error_code(), ["rest_upload_unknown_error", "rest_upload_sideload_error"], true)) {
        return $response;
    }
    $data = $response->get_error_data();
    $status = is_array($data) ? ($data["status"] ?? null) : null;
    if ($status !== 500 || !pfn_public_media_is_policy_message($response->get_error_message())) {
        return $response;
    }
    return new WP_Error("pfn_public_media_refused", $response->get_error_message(), ["status" => 403]);
}, 10, 3);

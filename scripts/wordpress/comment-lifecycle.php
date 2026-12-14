<?php
declare(strict_types=1);

const RUNTIME = "/workspace/wordpress-runtime";
const BASE = "http://127.0.0.1:8743";
const POST_ID = 6;
const OUT = "/workspace/artifacts/wordpress/runs/comment-text-only";
const OUTBOUND = "/home/ubuntu/.local/share/provisional-field-notes/wordpress/comment-outbound.log";

$startedAt = date(DATE_ATOM);
$run = gmdate("His");
if (!is_dir(OUT)) {
    mkdir(OUT, 0775, true);
}
file_put_contents(OUTBOUND, "");
chmod(OUTBOUND, 0600);

function wp_cli(array $args): array
{
    $cmd = array_merge(["php", "/tmp/wp-cli.phar", "--path=" . RUNTIME], $args);
    $process = proc_open($cmd, [0 => ["pipe", "r"], 1 => ["pipe", "w"], 2 => ["pipe", "w"]], $pipes, RUNTIME);
    if (!is_resource($process)) {
        throw new RuntimeException("wp-cli failed");
    }
    fclose($pipes[0]);
    $stdout = stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    return ["code" => proc_close($process), "stdout" => (string) $stdout];
}

function http(string $method, string $url, array $options = []): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HEADER => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_TIMEOUT => 30,
    ]);
    if (!empty($options["headers"])) {
        curl_setopt($ch, CURLOPT_HTTPHEADER, $options["headers"]);
    }
    if (array_key_exists("body", $options)) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $options["body"]);
    }
    $raw = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $size = (int) curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    curl_close($ch);
    $raw = $raw === false ? "" : $raw;
    return ["status" => $status, "body" => substr($raw, $size)];
}

function post_comment(string $content, string $name, string $email, int $parent = 0, array $extraHeaders = []): array
{
    return http("POST", BASE . "/wp-comments-post.php", [
        "headers" => array_merge(["Content-Type: application/x-www-form-urlencoded"], $extraHeaders),
        "body" => http_build_query([
            "comment" => $content,
            "author" => $name,
            "email" => $email,
            "comment_post_ID" => (string) POST_ID,
            "comment_parent" => (string) $parent,
        ]),
    ]);
}

function latest_content_for(string $emailFragment): string
{
    $result = wp_cli(["comment", "list", "--post_id=" . POST_ID, "--status=all", "--fields=comment_ID,comment_author_email,comment_content,comment_approved", "--format=json"]);
    $rows = json_decode($result["stdout"], true);
    if (!is_array($rows)) {
        return "";
    }
    $found = "";
    foreach ($rows as $row) {
        if (($row["comment_author_email"] ?? "") === $emailFragment) {
            $found = (string) ($row["comment_content"] ?? "");
        }
    }
    return $found;
}

$probes = [];
function add_probe(string $id, bool $ok, array $detail): void
{
    global $probes;
    $probes[] = ["id" => $id, "status" => $ok ? "PASS" : "FAIL", "detail" => $detail];
}

$form = http("GET", BASE . "/nextjs-app-router-cookies-prerender/");
add_probe("comment_form_has_no_file_input", $form["status"] === 200 && !str_contains($form["body"], 'type="file"') && str_contains($form["body"], 'name="comment"'), [
    "httpStatus" => $form["status"],
]);

$email = "reader.payload@example.invalid";
$payload = 'Visible words <script>alert(1)</script><img src="data:image/png;base64,iVBORw0KGgo=" alt="x"> <a href="https://example.invalid/photo.png">caption</a>';
$created = post_comment($payload, "Payload Reader", $email);
$stored = latest_content_for($email);
add_probe("direct_post_strips_script_image_data", $created["status"] === 302 && !str_contains(strtolower($stored), "<script") && !str_contains(strtolower($stored), "<img") && !str_contains(strtolower($stored), "data:image") && str_contains($stored, "Visible words"), [
    "httpStatus" => $created["status"],
    "storedHasScript" => str_contains(strtolower($stored), "<script"),
    "storedHasImg" => str_contains(strtolower($stored), "<img"),
    "storedHasDataImage" => str_contains(strtolower($stored), "data:image"),
    "storedKeepsWords" => str_contains($stored, "Visible words"),
]);

sleep(16);
$rest = http("POST", BASE . "/wp-json/wp/v2/comments", [
    "headers" => ["Content-Type: application/json"],
    "body" => json_encode([
        "post" => POST_ID,
        "author_name" => "Rest Payload",
        "author_email" => "reader.rest@example.invalid",
        "content" => '<img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"><script>alert(2)</script>Rest words',
    ]),
]);
$restStored = latest_content_for("reader.rest@example.invalid");
$restBlocked = in_array($rest["status"], [401, 403], true) && $restStored === "";
$restStripped = $rest["status"] < 400 && $restStored !== "" && !str_contains(strtolower($restStored), "<img") && !str_contains(strtolower($restStored), "<script") && !str_contains(strtolower($restStored), "data:image");
add_probe("rest_cannot_persist_renderable_payload", $restBlocked || $restStripped, [
    "httpStatus" => $rest["status"],
    "stored" => $restStored === "" ? "none" : "stripped_or_text",
]);

$public = http("GET", BASE . "/nextjs-app-router-cookies-prerender/");
$publicRest = http("GET", BASE . "/wp-json/wp/v2/comments?post=" . POST_ID);
$feed = http("GET", BASE . "/nextjs-app-router-cookies-prerender/feed/");
$hold = http("GET", BASE . "/wp-json/wp/v2/comments?post=" . POST_ID . "&status=hold");
$emailLeak = str_contains($public["body"], "@example.invalid") || str_contains($publicRest["body"], "@example.invalid") || str_contains($feed["body"], "@example.invalid") || str_contains($public["body"], "gravatar.com");
$pendingLeak = str_contains($public["body"], "Visible words") || str_contains($publicRest["body"], "Visible words") || str_contains($feed["body"], "Visible words");
add_probe("public_surfaces_hide_pending_email_and_payload", $public["status"] === 200 && !$emailLeak && !$pendingLeak && $hold["status"] === 401, [
    "page" => $public["status"],
    "rest" => $publicRest["status"],
    "feed" => $feed["status"],
    "holdStatus" => $hold["status"],
    "emailOrAvatarLeak" => $emailLeak,
    "pendingTextLeak" => $pendingLeak,
]);

sleep(16);
$urlEmail = "reader.url@example.invalid";
$urlPost = post_comment("See https://example.invalid/photo.png and ![shot](https://example.invalid/m.png) :)", "Url Reader", $urlEmail);
$urlId = 0;
$list = json_decode(wp_cli(["comment", "list", "--post_id=" . POST_ID, "--status=hold", "--fields=comment_ID,comment_author_email", "--format=json"])["stdout"], true);
if (is_array($list)) {
    foreach ($list as $row) {
        if (($row["comment_author_email"] ?? "") === $urlEmail) {
            $urlId = (int) $row["comment_ID"];
        }
    }
}
if ($urlId > 0) {
    wp_cli(["comment", "approve", (string) $urlId]);
}
$urlPage = http("GET", BASE . "/nextjs-app-router-cookies-prerender/");
$pos = strpos($urlPage["body"], "example.invalid/photo.png");
$slice = $pos === false ? "" : substr($urlPage["body"], max(0, $pos - 160), 320);
$hasLink = $pos !== false && str_contains($slice, "href=");
$hasImg = str_contains($slice, "<img") || str_contains($slice, "wp-smiley");
$markdownImage = str_contains($urlPage["body"], "![shot]");
add_probe("plain_url_markdown_and_smiley_are_not_images", $urlPost["status"] === 302 && $urlId > 0 && $hasLink && !$hasImg && $markdownImage, [
    "httpStatus" => $urlPost["status"],
    "hasLink" => $hasLink,
    "rendersImageOrSmiley" => $hasImg,
    "markdownKeptAsText" => $markdownImage,
]);

sleep(16);
$floodEmail = "reader.flood." . $run . "@example.invalid";
$firstFlood = post_comment("Flood " . $run . " sentence one.", "Flood Reader", $floodEmail);
$secondFlood = post_comment("Flood " . $run . " sentence two.", "Flood Other", "reader.flood2." . $run . "@example.invalid", 0, ["X-Forwarded-For: 203.0.113.50"]);
add_probe("native_flood_ignores_forged_forwarded_for", $firstFlood["status"] === 302 && $secondFlood["status"] !== 302 && (str_contains($secondFlood["body"], "too quickly") || str_contains($secondFlood["body"], "comment_flood")), [
    "first" => $firstFlood["status"],
    "second" => $secondFlood["status"],
    "quota5per10min" => "NOT_IMPLEMENTED",
    "quota20perDay" => "NOT_IMPLEMENTED",
    "reason" => "WordPress keys the 15 second flood check on REMOTE_ADDR or email. This fixture has no trusted proxy. A forged X-Forwarded-For does not create a second quota, and tunnel clients are not separated.",
]);

sleep(16);
$dup = post_comment("Flood " . $run . " sentence one.", "Flood Reader", $floodEmail);
add_probe("native_duplicate_comment", $dup["status"] !== 302 && str_contains($dup["body"], "Duplicate comment"), [
    "httpStatus" => $dup["status"],
]);

sleep(16);
$spamEmail = "reader.spam." . $run . "@example.invalid";
$spamPost = post_comment("Spam epsilon " . $run . " stays words.", "Spam Reader", $spamEmail);
$spamId = 0;
$spamRows = json_decode(wp_cli(["comment", "list", "--post_id=" . POST_ID, "--status=hold", "--fields=comment_ID,comment_author_email", "--format=json"])["stdout"], true);
if (is_array($spamRows)) {
    foreach ($spamRows as $row) {
        if (($row["comment_author_email"] ?? "") === $spamEmail) {
            $spamId = (int) $row["comment_ID"];
        }
    }
}
if ($spamId > 0) {
    wp_cli(["comment", "spam", (string) $spamId]);
}
$spamPage = http("GET", BASE . "/nextjs-app-router-cookies-prerender/");
add_probe("spam_is_not_public", $spamPost["status"] === 302 && $spamId > 0 && !str_contains($spamPage["body"], "Spam epsilon " . $run), [
    "httpStatus" => $spamPost["status"],
]);

sleep(16);
$rejectEmail = "reader.reject." . $run . "@example.invalid";
$rejectPost = post_comment("Reject zeta " . $run . " stays words.", "Reject Reader", $rejectEmail);
$rejectId = 0;
$rejectRows = json_decode(wp_cli(["comment", "list", "--post_id=" . POST_ID, "--status=hold", "--fields=comment_ID,comment_author_email", "--format=json"])["stdout"], true);
if (is_array($rejectRows)) {
    foreach ($rejectRows as $row) {
        if (($row["comment_author_email"] ?? "") === $rejectEmail) {
            $rejectId = (int) $row["comment_ID"];
        }
    }
}
if ($rejectId > 0) {
    wp_cli(["comment", "trash", (string) $rejectId]);
}
$trashed = trim(wp_cli(["comment", "get", (string) $rejectId, "--field=comment_approved"])["stdout"]);
$trashedPage = http("GET", BASE . "/nextjs-app-router-cookies-prerender/");
if ($rejectId > 0) {
    wp_cli(["comment", "untrash", (string) $rejectId]);
}
$restored = trim(wp_cli(["comment", "get", (string) $rejectId, "--field=comment_approved"])["stdout"]);
$restoredPage = http("GET", BASE . "/nextjs-app-router-cookies-prerender/");
add_probe("trash_is_reject_and_restore_stays_held", $rejectPost["status"] === 302 && $trashed === "trash" && $restored === "0" && !str_contains($trashedPage["body"], "Reject zeta " . $run) && !str_contains($restoredPage["body"], "Reject zeta " . $run), [
    "httpStatus" => $rejectPost["status"],
    "trashed" => $trashed,
    "restored" => $restored,
]);

sleep(16);
$parentPost = post_comment("Parent eta " . $run . " stays words.", "Parent Reader", "reader.parent." . $run . "@example.invalid");
$parentId = 0;
$parentRows = json_decode(wp_cli(["comment", "list", "--post_id=" . POST_ID, "--status=hold", "--fields=comment_ID,comment_author_email", "--format=json"])["stdout"], true);
if (is_array($parentRows)) {
    foreach ($parentRows as $row) {
        if (($row["comment_author_email"] ?? "") === "reader.parent." . $run . "@example.invalid") {
            $parentId = (int) $row["comment_ID"];
        }
    }
}
if ($parentId > 0) {
    wp_cli(["comment", "approve", (string) $parentId]);
}
sleep(16);
$childPost = post_comment("Child theta " . $run . " stays words.", "Child Reader", "reader.child." . $run . "@example.invalid", $parentId);
$childId = 0;
$childRows = json_decode(wp_cli(["comment", "list", "--post_id=" . POST_ID, "--status=hold", "--fields=comment_ID,comment_author_email", "--format=json"])["stdout"], true);
if (is_array($childRows)) {
    foreach ($childRows as $row) {
        if (($row["comment_author_email"] ?? "") === "reader.child." . $run . "@example.invalid") {
            $childId = (int) $row["comment_ID"];
        }
    }
}
if ($childId > 0) {
    wp_cli(["comment", "approve", (string) $childId]);
}
if ($parentId > 0) {
    wp_cli(["comment", "trash", (string) $parentId]);
}
$orphanPage = http("GET", BASE . "/nextjs-app-router-cookies-prerender/");
$childById = $childId > 0 ? http("GET", BASE . "/wp-json/wp/v2/comments/" . $childId) : ["status" => 0, "body" => ""];
add_probe("trashed_parent_hides_approved_child", $parentPost["status"] === 302 && $childPost["status"] === 302 && !str_contains($orphanPage["body"], "Child theta " . $run) && !str_contains($orphanPage["body"], "Parent eta " . $run) && $childById["status"] === 401, [
    "parentStatus" => $parentPost["status"],
    "childStatus" => $childPost["status"],
    "childById" => $childById["status"],
]);

$payloadId = 0;
$payloadRows = json_decode(wp_cli(["comment", "list", "--post_id=" . POST_ID, "--status=all", "--fields=comment_ID,comment_author_email", "--format=json"])["stdout"], true);
if (is_array($payloadRows)) {
    foreach ($payloadRows as $row) {
        if (($row["comment_author_email"] ?? "") === "reader.payload@example.invalid") {
            $payloadId = (int) $row["comment_ID"];
        }
    }
}
$byId = $payloadId > 0 ? http("GET", BASE . "/wp-json/wp/v2/comments/" . $payloadId) : ["status" => 0, "body" => ""];
add_probe("anonymous_comment_by_id_hides_pending", $byId["status"] === 401 && !str_contains($byId["body"], "example.invalid"), [
    "httpStatus" => $byId["status"],
]);

file_put_contents(OUTBOUND, "");
wp_cli(["eval", 'wp_mail("nobody@example.invalid", "probe", "probe");']);
wp_cli(["eval", 'wp_remote_get("https://secure.gravatar.com/avatar/probe");']);
$outbound = (string) file_get_contents(OUTBOUND);
add_probe("outbound_mail_and_gravatar_are_blocked", str_contains($outbound, "mail") && str_contains($outbound, "http secure.gravatar.com"), [
    "mailBlocked" => str_contains($outbound, "mail"),
    "gravatarBlocked" => str_contains($outbound, "http secure.gravatar.com"),
]);
$pings = trim(wp_cli(["eval", "echo pings_open(" . POST_ID . ") ? 'open' : 'closed';"])["stdout"]);
add_probe("existing_article_pings_closed", $pings === "closed", ["pings" => $pings]);

sleep(16);
$editorJar = "/tmp/pfn-editor-comment.txt";
if (is_file($editorJar)) {
    unlink($editorJar);
}
touch($editorJar);
chmod($editorJar, 0600);
$ch = curl_init(BASE . "/wp-login.php");
curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_COOKIEJAR => $editorJar, CURLOPT_COOKIEFILE => $editorJar]);
curl_exec($ch);
curl_close($ch);
$ch = curl_init(BASE . "/wp-login.php");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_COOKIEJAR => $editorJar,
    CURLOPT_COOKIEFILE => $editorJar,
    CURLOPT_POSTFIELDS => http_build_query([
        "log" => "fixture-editor",
        "pwd" => trim((string) file_get_contents("/home/ubuntu/.local/share/provisional-field-notes/wordpress/editor-password")),
        "wp-submit" => "Log In",
        "redirect_to" => BASE . "/wp-admin/",
        "testcookie" => "1",
    ]),
]);
curl_exec($ch);
curl_close($ch);
$ch = curl_init(BASE . "/wp-comments-post.php");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HEADER => true,
    CURLOPT_COOKIEJAR => $editorJar,
    CURLOPT_COOKIEFILE => $editorJar,
    CURLOPT_POSTFIELDS => http_build_query([
        "comment" => "Editor reply iota 1001 stays words.",
        "comment_post_ID" => (string) POST_ID,
        "comment_parent" => "0",
    ]),
]);
$editorRaw = curl_exec($ch);
$editorStatus = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
curl_close($ch);
unlink($editorJar);
$editorApproved = trim(wp_cli(["eval", "\$rows=get_comments(['post_id'=>" . POST_ID . ",'status'=>'all','search'=>'Editor reply iota 1001']); echo \$rows? \$rows[0]->comment_approved : 'missing';"])["stdout"]);
add_probe("editor_text_reply_is_held", $editorStatus === 302 && $editorApproved === "0" && !str_contains((string) $editorRaw, "example.invalid"), [
    "httpStatus" => $editorStatus,
    "approvedField" => $editorApproved,
]);

$failed = array_values(array_map(static fn ($probe) => $probe["id"], array_filter($probes, static fn ($probe) => $probe["status"] !== "PASS")));
$report = [
    "runId" => "comment-text-only-http",
    "startedAt" => $startedAt,
    "finishedAt" => date(DATE_ATOM),
    "probes" => $probes,
    "failed" => $failed,
    "result" => $failed === [] ? "PASS" : "FAIL",
    "rateLimit" => [
        "native15Seconds" => "tested",
        "sameSource5Per10Minutes" => "NOT_IMPLEMENTED",
        "sameSource20PerDay" => "NOT_IMPLEMENTED",
        "reason" => "No trusted proxy is configured. REMOTE_ADDR for a direct request is the local peer, and X-Forwarded-For is not honored. Tunnel visitors cannot be separated without trusting a forgeable header or collecting a fingerprint.",
        "concurrent" => "UNTESTED",
    ],
];
file_put_contents(OUT . "/http-report.json", json_encode($report, JSON_PRETTY_PRINT) . "\n");
echo json_encode(["result" => $report["result"], "failed" => $failed], JSON_PRETTY_PRINT), "\n";
exit($failed === [] ? 0 : 1);

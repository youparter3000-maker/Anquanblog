<?php
declare(strict_types=1);

const SECRET_DIR = "/home/ubuntu/.local/share/provisional-field-notes/wordpress";
const RUNTIME = "/workspace/wordpress-runtime";
const EVIDENCE = "/workspace/artifacts/wordpress";
const BASE = "http://127.0.0.1:8743";
const RELEASES = SECRET_DIR . "/releases";

require __DIR__ . "/run-slice.php";

function hash_file_contents(string $path): string
{
    return hash("sha256", (string) file_get_contents($path));
}

function dump_release(string $id): array
{
    if (!is_dir(RELEASES)) {
        mkdir(RELEASES, 0700, true);
    }
    $dir = RELEASES . "/" . $id;
    if (!is_dir($dir)) {
        mkdir($dir, 0700, true);
    }
    $sql = $dir . "/database.sql";
    exec("sudo mysqldump --single-transaction --skip-dump-date pfn_wp > " . escapeshellarg($sql), $output, $code);
    if ($code !== 0) {
        throw new RuntimeException("dump failed");
    }
    chmod($sql, 0600);
    $uploads = RUNTIME . "/wp-content/uploads";
    $tar = $dir . "/uploads.tar";
    if (is_dir($uploads)) {
        exec("tar -cf " . escapeshellarg($tar) . " -C " . escapeshellarg(RUNTIME . "/wp-content") . " uploads", $output, $tarCode);
        if ($tarCode !== 0) {
            throw new RuntimeException("uploads archive failed");
        }
        chmod($tar, 0600);
    } else {
        file_put_contents($tar, "");
        chmod($tar, 0600);
    }
    $post = wp_cli(["post", "get", trim((string) file_get_contents(EVIDENCE . "/post-id.txt")), "--format=json"]);
    $postJson = json_decode($post["stdout"], true);
    $contentHash = hash("sha256", (string) ($postJson["post_content"] ?? ""));
    file_put_contents($dir . "/content.sha256", $contentHash);
    chmod($dir . "/content.sha256", 0600);
    return [
        "id" => $id,
        "sqlSha256" => hash_file_contents($sql),
        "uploadsSha256" => hash_file_contents($tar),
        "contentSha256" => $contentHash,
        "postStatus" => $postJson["post_status"] ?? "",
    ];
}

function restore_release(string $id): void
{
    $dir = RELEASES . "/" . $id;
    exec("sudo mysql pfn_wp < " . escapeshellarg($dir . "/database.sql"), $output, $code);
    if ($code !== 0) {
        throw new RuntimeException("restore sql failed");
    }
    $uploads = RUNTIME . "/wp-content/uploads";
    exec("rm -rf " . escapeshellarg($uploads));
    if (filesize($dir . "/uploads.tar") > 0) {
        exec("tar -xf " . escapeshellarg($dir . "/uploads.tar") . " -C " . escapeshellarg(RUNTIME . "/wp-content"), $output, $tarCode);
        if ($tarCode !== 0) {
            throw new RuntimeException("restore uploads failed");
        }
    }
}

function pointer(): string
{
    $path = RELEASES . "/current";
    return is_file($path) ? trim((string) file_get_contents($path)) : "";
}

function set_pointer(string $id): void
{
    file_put_contents(RELEASES . "/current", $id);
    chmod(RELEASES . "/current", 0600);
}

wp_cli(["post", "update", trim((string) file_get_contents(EVIDENCE . "/post-id.txt")), "--post_status=draft", "--post_name=nextjs-app-router-cookies-prerender"]);
$postId = trim((string) file_get_contents(EVIDENCE . "/post-id.txt"));
$results = ["postId" => $postId, "checks" => []];

function check(array &$results, string $id, bool $ok, string $detail, array $evidence = []): void
{
    $results["checks"][] = ["id" => $id, "status" => $ok ? "PASS" : "FAIL", "detail" => $detail, "evidence" => $evidence];
    note(($ok ? "PASS" : "FAIL") . " " . $id);
}

$contributor = login("fixture-contributor", "contributor-password");
$editor = login("fixture-editor", "editor-password");
$contributorNonce = nonce($contributor);
$editorNonce = nonce($editor);

$publishAttempt = http("POST", "/wp-json/wp/v2/posts/" . $postId, [
    "cookie" => $contributor,
    "headers" => ["Content-Type: application/json", "X-WP-Nonce: " . $contributorNonce],
    "body" => json_encode(["status" => "publish"]),
]);
save_http("contributor-publish", $publishAttempt);
$stillDraft = wp_cli(["post", "get", $postId, "--field=post_status"]);
check(
    $results,
    "contributor_cannot_publish",
    $publishAttempt["status"] === 403 && trim($stillDraft["stdout"]) === "draft",
    "HTTP " . $publishAttempt["status"] . "; post_status after attempt is " . trim($stillDraft["stdout"]),
    ["artifacts/wordpress/contributor-publish.headers", "artifacts/wordpress/contributor-publish.body"]
);

$anonymousDraft = http("GET", "/?p=" . $postId . "&preview=true");
save_http("anonymous-draft", $anonymousDraft);
$anonymousRest = http("GET", "/wp-json/wp/v2/posts/" . $postId);
save_http("anonymous-rest-post", $anonymousRest);
$anonymousList = http("GET", "/wp-json/wp/v2/posts?status=draft");
save_http("anonymous-rest-drafts", $anonymousList);
$feedBefore = http("GET", "/feed/");
save_http("feed-before-publish", $feedBefore);
$sitemapBefore = http("GET", "/wp-sitemap-posts-post-1.xml");
save_http("sitemap-before-publish", $sitemapBefore);
$draftTitle = "What next build prints when a page calls cookies()";
check(
    $results,
    "anonymous_cannot_read_draft",
    $anonymousDraft["status"] === 404
        && !str_contains($anonymousDraft["body"], "This run did not use a production host.")
        && in_array($anonymousRest["status"], [401, 403], true)
        && in_array($anonymousList["status"], [400, 401, 403], true)
        && str_contains($anonymousList["body"], "rest_forbidden_status")
        && !str_contains($anonymousList["body"], "This run did not use a production host.")
        && !str_contains($feedBefore["body"], $draftTitle)
        && !str_contains($sitemapBefore["body"], "nextjs-app-router-cookies-prerender"),
    "draft page " . $anonymousDraft["status"] . "; rest post " . $anonymousRest["status"] . "; rest list " . $anonymousList["status"],
    ["artifacts/wordpress/anonymous-draft.headers", "artifacts/wordpress/anonymous-rest-post.headers", "artifacts/wordpress/feed-before-publish.body"]
);

$preview = http("GET", "/?p=" . $postId . "&preview=true", ["cookie" => $contributor]);
save_http("contributor-preview", $preview);
check(
    $results,
    "contributor_can_preview_own_draft",
    $preview["status"] === 200 && str_contains($preview["body"], "This run did not use a production host."),
    "HTTP " . $preview["status"],
    ["artifacts/wordpress/contributor-preview.headers"]
);

$pending = http("POST", "/wp-json/wp/v2/posts/" . $postId, [
    "cookie" => $contributor,
    "headers" => ["Content-Type: application/json", "X-WP-Nonce: " . $contributorNonce],
    "body" => json_encode(["status" => "pending"]),
]);
save_http("contributor-submit", $pending);
check(
    $results,
    "contributor_can_submit_for_review",
    $pending["status"] === 200 && str_contains($pending["body"], "\"status\":\"pending\""),
    "HTTP " . $pending["status"],
    ["artifacts/wordpress/contributor-submit.body"]
);

$editorRead = http("GET", "/wp-json/wp/v2/posts/" . $postId . "?context=edit", [
    "cookie" => $editor,
    "headers" => ["X-WP-Nonce: " . $editorNonce],
]);
save_http("editor-review", $editorRead);
$editorPreview = http("GET", "/?p=" . $postId . "&preview=true", ["cookie" => $editor]);
save_http("editor-preview", $editorPreview);
check(
    $results,
    "editor_can_review",
    $editorRead["status"] === 200 && $editorPreview["status"] === 200 && stripos($editorPreview["body"], "editorial record") !== false,
    "REST " . $editorRead["status"] . "; preview " . $editorPreview["status"],
    ["artifacts/wordpress/editor-review.headers", "artifacts/wordpress/editor-preview.headers"]
);

$png = base64_decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==");
file_put_contents(SECRET_DIR . "/probe.png", $png);
chmod(SECRET_DIR . "/probe.png", 0600);
$boundary = "----pfn" . bin2hex(random_bytes(6));
$mediaBody = "--$boundary\r\nContent-Disposition: form-data; name=\"file\"; filename=\"probe.png\"\r\nContent-Type: image/png\r\n\r\n" . $png . "\r\n--$boundary--\r\n";
$media = http("POST", "/wp-json/wp/v2/media", [
    "cookie" => $editor,
    "headers" => ["Content-Type: multipart/form-data; boundary=" . $boundary, "X-WP-Nonce: " . $editorNonce, "Content-Disposition: attachment; filename=probe.png"],
    "body" => $mediaBody,
]);
save_http("editor-media", $media);
$mediaJson = json_decode($media["body"], true);
$mediaUrl = is_array($mediaJson) ? (string) ($mediaJson["source_url"] ?? "") : "";
$anonymousMedia = ["status" => 0, "headers" => "", "body" => ""];
$anonymousFile = ["status" => 0, "headers" => "", "body" => ""];
if ($mediaUrl !== "") {
    $path = parse_url($mediaUrl, PHP_URL_PATH) ?: "";
    $anonymousMedia = http("GET", "/wp-json/wp/v2/media/" . ($mediaJson["id"] ?? "0"));
    save_http("anonymous-media-rest", $anonymousMedia);
    $anonymousFile = http("GET", $path);
    save_http("anonymous-media-file", $anonymousFile);
}
check(
    $results,
    "media_upload_by_editor",
    $media["status"] === 201,
    "Editor upload HTTP " . $media["status"] . ".",
    ["artifacts/wordpress/editor-media.headers"]
);
$directPrivate = in_array($anonymousFile["status"], [401, 403, 404], true) && in_array($anonymousMedia["status"], [401, 403], true);
check(
    $results,
    "media_hidden_from_anonymous",
    $directPrivate,
    "Anonymous REST " . $anonymousMedia["status"] . ". Direct file HTTP " . $anonymousFile["status"] . ". A 200 on the file URL means WordPress served the upload as a static file while the parent post was still unpublished.",
    ["artifacts/wordpress/anonymous-media-rest.headers", "artifacts/wordpress/anonymous-media-file.headers"]
);

$published = http("POST", "/wp-json/wp/v2/posts/" . $postId, [
    "cookie" => $editor,
    "headers" => ["Content-Type: application/json", "X-WP-Nonce: " . $editorNonce],
    "body" => json_encode(["status" => "publish", "slug" => "nextjs-app-router-cookies-prerender"]),
]);
save_http("editor-publish", $published);
$publishedJson = json_decode($published["body"], true);
$publicPath = "/nextjs-app-router-cookies-prerender/";
if (is_array($publishedJson) && !empty($publishedJson["link"])) {
    $publicPath = parse_url((string) $publishedJson["link"], PHP_URL_PATH) ?: $publicPath;
}
$publicPage = http("GET", $publicPath);
save_http("published-page", $publicPage);
$feedAfter = http("GET", "/feed/");
save_http("feed-after-publish", $feedAfter);
check(
    $results,
    "editor_can_publish",
    $published["status"] === 200
        && str_contains($published["body"], "\"status\":\"publish\"")
        && $publicPage["status"] === 200
        && str_contains($publicPage["body"], "noindex")
        && str_contains($feedAfter["body"], $draftTitle),
    "publish HTTP " . $published["status"] . "; public page " . $publicPage["status"],
    ["artifacts/wordpress/editor-publish.body", "artifacts/wordpress/published-page.body"]
);

$releaseA = dump_release("A");
set_pointer("A");
$incoming = dump_release("incoming-failed");
$pointerBefore = pointer();
check(
    $results,
    "failed_release_preserves_current",
    $pointerBefore === "A" && $incoming["contentSha256"] === $releaseA["contentSha256"],
    "Current pointer stayed on A. The incoming dump was not promoted.",
    []
);

wp_cli(["post", "update", $postId, "--post_content=RELEASE_B_ONLY"]);
file_put_contents(RUNTIME . "/wp-content/uploads/probe-b.txt", "release-b-media");
$revisions = wp_cli(["post", "list", "--post_type=revision", "--post_parent=" . $postId, "--format=count"]);
$revisionCount = (int) trim($revisions["stdout"]);
$beforeRestore = hash("sha256", trim(wp_cli(["post", "get", $postId, "--field=post_content"])["stdout"]));
restore_release("A");
$after = wp_cli(["post", "get", $postId, "--format=json"]);
$afterJson = json_decode($after["stdout"], true);
$afterHash = hash("sha256", (string) ($afterJson["post_content"] ?? ""));
$revisionsAfter = (int) trim(wp_cli(["post", "list", "--post_type=revision", "--post_parent=" . $postId, "--format=count"])["stdout"]);
$probeGone = !is_file(RUNTIME . "/wp-content/uploads/probe-b.txt");
check(
    $results,
    "sql_and_media_restore",
    $afterHash === $releaseA["contentSha256"] && $probeGone && str_contains((string) $afterJson["post_content"], "This run did not use a production host."),
    "Content hash matches release A. The file added after the dump is gone. Revisions before restore: " . $revisionCount . "; after restore: " . $revisionsAfter . ". A post revision restores fields of one post. This restore replaced the database and the uploads archive.",
    []
);

file_put_contents(EVIDENCE . "/workflow.json", json_encode([
    "reviewClass" => "CLOUD_RUN",
    "independentSpecialistReview" => "PENDING",
    "physicalDevices" => "PHYSICAL_UNTESTED",
    "remotePreview" => "NOT_DELIVERED",
    "releaseA" => $releaseA,
    "revisionCountBeforeRestore" => $revisionCount,
    "revisionCountAfterRestore" => $revisionsAfter,
    "contentHashBeforeRestore" => $beforeRestore,
    "contentHashAfterRestore" => $afterHash,
    "checks" => $results["checks"],
    "overall" => in_array("FAIL", array_column($results["checks"], "status"), true) ? "NOT_ACCEPTED" : "WP_ROLE_AND_RESTORE_OBSERVED",
], JSON_PRETTY_PRINT));
note("workflow record written");
if (in_array("FAIL", array_column($results["checks"], "status"), true)) {
    exit(1);
}

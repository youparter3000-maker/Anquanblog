<?php
declare(strict_types=1);

const RUNTIME = "/workspace/wordpress-runtime";
const SECRET_DIR = "/home/ubuntu/.local/share/provisional-field-notes/wordpress";
const QUARANTINE = SECRET_DIR . "/quarantine/public-media-experiment";
const BASE = "http://127.0.0.1:8743";
const POLICY_SOURCE = "/workspace/scripts/wordpress/mu-plugins/public-media-contract.php";
const POLICY_RUNTIME = RUNTIME . "/wp-content/mu-plugins/public-media-contract.php";
const OUT = "/workspace/artifacts/wordpress/runs/public-media-experiment";
const PROBES = ["2026/11/probe.png", "2026/11/probe-1.png"];

$startedAt = date(DATE_ATOM);
if (!is_dir(OUT)) {
    mkdir(OUT, 0775, true);
}

function redact(string $text): string
{
    foreach (["db-password", "admin-password", "contributor-password", "editor-password"] as $name) {
        $path = SECRET_DIR . "/" . $name;
        if (!is_file($path)) {
            continue;
        }
        $value = trim((string) file_get_contents($path));
        if ($value !== "") {
            $text = str_replace($value, "[redacted]", $text);
        }
    }
    return preg_replace("/(wordpress_[a-z0-9_]+=)[^;\\s]+/i", "$1[redacted]", $text) ?? $text;
}

function wp_cli(array $args): array
{
    $cmd = array_merge(["php", "/tmp/wp-cli.phar", "--path=" . RUNTIME], $args);
    $process = proc_open($cmd, [0 => ["pipe", "r"], 1 => ["pipe", "w"], 2 => ["pipe", "w"]], $pipes, RUNTIME);
    if (!is_resource($process)) {
        throw new RuntimeException("wp-cli failed to start");
    }
    fclose($pipes[0]);
    $stdout = stream_get_contents($pipes[1]);
    $stderr = stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    return ["code" => proc_close($process), "stdout" => (string) $stdout, "stderr" => redact((string) $stderr)];
}

function secret(string $name): string
{
    $value = trim((string) file_get_contents(SECRET_DIR . "/" . $name));
    if ($value === "") {
        throw new RuntimeException("missing secret");
    }
    return $value;
}

function http(string $method, string $url, array $options = []): array
{
    $ch = curl_init($url);
    $headers = $options["headers"] ?? [];
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HEADER => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_TIMEOUT => 30,
    ]);
    if (isset($options["cookie"])) {
        curl_setopt($ch, CURLOPT_COOKIEJAR, $options["cookie"]);
        curl_setopt($ch, CURLOPT_COOKIEFILE, $options["cookie"]);
    }
    if (array_key_exists("body", $options)) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $options["body"]);
    }
    if ($headers) {
        curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
    }
    $raw = curl_exec($ch);
    if ($raw === false) {
        $error = curl_error($ch);
        curl_close($ch);
        return ["status" => 0, "body" => redact($error)];
    }
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $headerSize = (int) curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    $contentType = (string) curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
    curl_close($ch);
    $body = substr($raw, $headerSize);
    return [
        "status" => $status,
        "contentType" => $contentType,
        "body" => redact($body),
        "bodySha256" => hash("sha256", $body),
    ];
}

function serves_saved_file(string $url, string $fileHash): bool
{
    $response = http("GET", $url);
    $slashed = http("GET", rtrim($url, "/") . "/");
    $image = static fn (array $item): bool => str_starts_with(strtolower($item["contentType"]), "image/");
    return $response["bodySha256"] === $fileHash
        || $slashed["bodySha256"] === $fileHash
        || $image($response)
        || $image($slashed);
}

function login(string $user, string $secretName): string
{
    $jar = SECRET_DIR . "/experiment-cookie-" . $user . ".txt";
    if (is_file($jar)) {
        unlink($jar);
    }
    touch($jar);
    chmod($jar, 0600);
    http("GET", BASE . "/wp-login.php", ["cookie" => $jar]);
    http("POST", BASE . "/wp-login.php", [
        "cookie" => $jar,
        "headers" => ["Content-Type: application/x-www-form-urlencoded"],
        "body" => http_build_query([
            "log" => $user,
            "pwd" => secret($secretName),
            "wp-submit" => "Log In",
            "redirect_to" => BASE . "/wp-admin/",
            "testcookie" => "1",
        ]),
    ]);
    $check = http("GET", BASE . "/wp-admin/", ["cookie" => $jar]);
    if ($check["status"] !== 200 || (!str_contains($check["body"], "adminmenu") && !str_contains($check["body"], "Dashboard"))) {
        throw new RuntimeException("login failed for " . $user . " status " . $check["status"]);
    }
    return $jar;
}

function nonce(string $jar): string
{
    $response = http("GET", BASE . "/wp-admin/admin-ajax.php?action=rest-nonce", ["cookie" => $jar]);
    $value = trim($response["body"]);
    if ($response["status"] !== 200 || $value === "" || $value === "0") {
        throw new RuntimeException("nonce failed");
    }
    return $value;
}

function attachment_ids(): array
{
    $result = wp_cli(["post", "list", "--post_type=attachment", "--format=ids"]);
    $ids = preg_split("/\s+/", trim($result["stdout"])) ?: [];
    $ids = array_values(array_filter($ids, static fn ($id) => $id !== ""));
    sort($ids);
    return $ids;
}

function upload_files(): array
{
    $root = RUNTIME . "/wp-content/uploads";
    $files = [];
    if (!is_dir($root)) {
        return $files;
    }
    $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS));
    foreach ($iterator as $file) {
        if (!$file->isFile()) {
            continue;
        }
        $relative = substr($file->getPathname(), strlen($root) + 1);
        $files[$relative] = hash_file("sha256", $file->getPathname());
    }
    ksort($files);
    return $files;
}

function residue(array $beforeIds, array $afterIds, array $beforeFiles, array $afterFiles): array
{
    return [
        "newAttachmentIds" => array_values(array_diff($afterIds, $beforeIds)),
        "newFiles" => array_keys(array_diff_key($afterFiles, $beforeFiles)),
    ];
}

function make_png(string $path): void
{
    $image = imagecreatetruecolor(800, 600);
    $color = imagecolorallocate($image, 18, 72, 140);
    imagefilledrectangle($image, 0, 0, 799, 599, $color);
    imagepng($image, $path);
    imagedestroy($image);
}

function git(array $args): string
{
    $process = proc_open(array_merge(["git"], $args), [1 => ["pipe", "w"], 2 => ["pipe", "w"]], $pipes, "/workspace");
    if (!is_resource($process)) {
        return "";
    }
    $stdout = stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    proc_close($process);
    return trim((string) $stdout);
}

function install_policy(): void
{
    if (!copy(POLICY_SOURCE, POLICY_RUNTIME)) {
        throw new RuntimeException("policy copy failed");
    }
    chmod(POLICY_RUNTIME, 0644);
}

function quarantine(): array
{
    if (!is_dir(QUARANTINE . "/files")) {
        mkdir(QUARANTINE . "/files", 0700, true);
    }
    chmod(QUARANTINE, 0700);
    $files = [];
    foreach (PROBES as $relative) {
        $source = RUNTIME . "/wp-content/uploads/" . $relative;
        if (!is_file($source)) {
            throw new RuntimeException("probe missing: " . $relative);
        }
        $backup = QUARANTINE . "/files/" . $relative;
        if (!is_dir(dirname($backup))) {
            mkdir(dirname($backup), 0700, true);
        }
        if (!copy($source, $backup)) {
            throw new RuntimeException("backup copy failed");
        }
        chmod($backup, 0600);
        $hash = hash_file("sha256", $source);
        if ($hash !== hash_file("sha256", $backup)) {
            throw new RuntimeException("backup hash mismatch");
        }
        unlink($source);
        $files[] = ["relative" => $relative, "sha256" => $hash, "bytes" => filesize($backup)];
    }
    $manifest = ["files" => $files, "createdAt" => date(DATE_ATOM)];
    file_put_contents(QUARANTINE . "/manifest.json", json_encode($manifest, JSON_PRETTY_PRINT));
    chmod(QUARANTINE . "/manifest.json", 0600);
    return $manifest;
}

function direct_status(string $relative): int
{
    return http("GET", BASE . "/wp-content/uploads/" . $relative)["status"];
}

$probes = [];
function add_probe(string $id, bool $ok, array $detail): void
{
    global $probes;
    $probes[] = ["id" => $id, "status" => $ok ? "PASS" : "FAIL", "detail" => $detail];
}

$head = git(["rev-parse", "HEAD"]);
$porcelain = git(["status", "--porcelain=v1"]);
$scriptHashes = [
    "scripts/wordpress/public-media-experiment.php" => hash_file("sha256", __FILE__),
    "scripts/wordpress/mu-plugins/public-media-contract.php" => hash_file("sha256", POLICY_SOURCE),
    "scripts/wordpress/rollback-public-media.php" => hash_file("sha256", "/workspace/scripts/wordpress/rollback-public-media.php"),
];
$configHash = hash_file("sha256", RUNTIME . "/wp-config.php");
$stagingHash = hash_file("sha256", RUNTIME . "/wp-content/mu-plugins/staging-noindex.php");
$second = ["files" => []];

try {
install_policy();
if (!is_file(RUNTIME . "/wp-content/uploads/" . PROBES[0]) && is_file(QUARANTINE . "/files/" . PROBES[0])) {
    passthru("php " . escapeshellarg("/workspace/scripts/wordpress/rollback-public-media.php"), $prepared);
    if ($prepared !== 0) {
        throw new RuntimeException("could not restore probes for a repeatable run");
    }
    install_policy();
}
$firstQuarantine = quarantine();
$firstBlocked = true;
$firstDetail = [];
foreach ($firstQuarantine["files"] as $file) {
    $url = BASE . "/wp-content/uploads/" . $file["relative"];
    $seen = http("GET", $url);
    $slashed = http("GET", $url . "/");
    $absent = !is_file(RUNTIME . "/wp-content/uploads/" . $file["relative"]);
    $blocked = $absent && !serves_saved_file($url, $file["sha256"]);
    $firstBlocked = $firstBlocked && $blocked;
    $firstDetail[$file["relative"]] = [
        "absent" => $absent,
        "status" => $seen["status"],
        "contentType" => $seen["contentType"],
        "slashedStatus" => $slashed["status"],
        "slashedContentType" => $slashed["contentType"],
    ];
}
add_probe("quarantine_direct_get", $firstBlocked, $firstDetail);

passthru("php " . escapeshellarg("/workspace/scripts/wordpress/rollback-public-media.php"), $rollbackCode);
install_policy();
$restored = [];
foreach (PROBES as $relative) {
    $restored[$relative] = [
        "status" => direct_status($relative),
        "present" => is_file(RUNTIME . "/wp-content/uploads/" . $relative),
        "hashMatchesBackup" => is_file(RUNTIME . "/wp-content/uploads/" . $relative)
            && hash_file("sha256", RUNTIME . "/wp-content/uploads/" . $relative) === hash_file("sha256", QUARANTINE . "/files/" . $relative),
    ];
}
add_probe(
    "rollback_restores_bytes",
    $rollbackCode === 0 && array_reduce($restored, static fn ($ok, $item) => $ok && $item["status"] === 200 && $item["present"] && $item["hashMatchesBackup"], true),
    ["rollbackExit" => $rollbackCode, "results" => $restored]
);

$second = quarantine();
$secondBlocked = true;
$secondDetail = [];
foreach ($second["files"] as $file) {
    $url = BASE . "/wp-content/uploads/" . $file["relative"];
    $absent = !is_file(RUNTIME . "/wp-content/uploads/" . $file["relative"]);
    $blocked = $absent && !serves_saved_file($url, $file["sha256"]);
    $secondBlocked = $secondBlocked && $blocked;
    $secondDetail[$file["relative"]] = ["absent" => $absent, "status" => http("GET", $url)["status"]];
}
add_probe("requarantine_direct_get", $secondBlocked, $secondDetail);

$editor = login("fixture-editor", "editor-password");
$contributor = login("fixture-contributor", "contributor-password");
$editorNonce = nonce($editor);
$contributorNonce = nonce($contributor);
$mediaNonce = trim(wp_cli(["eval", "--user=fixture-editor", 'echo wp_create_nonce("media-form");'])["stdout"]);
if ($mediaNonce === "" || $mediaNonce === "0") {
    throw new RuntimeException("media nonce missing");
}
$png = SECRET_DIR . "/experiment-800.png";
make_png($png);
chmod($png, 0600);

function create_post(string $status, string $title, string $password = ""): int
{
    $args = ["post", "create", "--post_type=post", "--post_status=" . $status, "--post_title=" . $title, "--porcelain"];
    if ($password !== "") {
        $args[] = "--post_password=" . $password;
    }
    $result = wp_cli($args);
    if ($result["code"] !== 0) {
        throw new RuntimeException("post create failed");
    }
    return (int) trim($result["stdout"]);
}

$created = [
    "draft" => create_post("draft", "Contract experiment draft"),
    "pending" => create_post("pending", "Contract experiment pending"),
    "private" => create_post("private", "Contract experiment private"),
    "password" => create_post("publish", "Contract experiment password", "contract-post-password"),
    "public" => create_post("publish", "Contract experiment public"),
];

function no_residue_probe(string $id, array $response, bool $deniedShape): void
{
    global $before;
    $afterIds = attachment_ids();
    $afterFiles = upload_files();
    $diff = residue($before["ids"], $afterIds, $before["files"], $afterFiles);
    $clean = $diff["newAttachmentIds"] === [] && $diff["newFiles"] === [];
    add_probe($id, $clean && $deniedShape, [
        "httpStatus" => $response["status"],
        "residue" => $diff,
        "bodyHasRefusalOrDenial" => str_contains($response["body"], "published post")
            || str_contains($response["body"], "not allowed")
            || str_contains($response["body"], "upload_files")
            || str_contains($response["body"], "faultCode"),
    ]);
}

function begin(): array
{
    return ["ids" => attachment_ids(), "files" => upload_files()];
}

function rest_multipart(string $jar, string $nonce, int $postId, string $name): array
{
    global $png;
    $url = BASE . "/wp-json/wp/v2/media";
    return http("POST", $url, [
        "cookie" => $jar,
        "headers" => ["X-WP-Nonce: " . $nonce],
        "body" => [
            "file" => new CURLFile($png, "image/png", $name),
            "post" => (string) $postId,
        ],
    ]);
}

$cases = [
    ["rest_multipart_draft", $editor, $editorNonce, $created["draft"], "contract-draft.png"],
    ["rest_multipart_pending", $editor, $editorNonce, $created["pending"], "contract-pending.png"],
    ["rest_multipart_private", $editor, $editorNonce, $created["private"], "contract-private.png"],
    ["rest_multipart_password", $editor, $editorNonce, $created["password"], "contract-password.png"],
    ["rest_multipart_unattached", $editor, $editorNonce, 0, "contract-unattached.png"],
];
foreach ($cases as [$id, $jar, $token, $postId, $name]) {
    $before = begin();
    $body = ["file" => new CURLFile($png, "image/png", $name)];
    if ($postId > 0) {
        $body["post"] = (string) $postId;
    }
    $response = http("POST", BASE . "/wp-json/wp/v2/media", [
        "cookie" => $jar,
        "headers" => ["X-WP-Nonce: " . $token],
        "body" => $body,
    ]);
    no_residue_probe($id, $response, $response["status"] !== 201);
}

$before = begin();
$raw = http("POST", BASE . "/wp-json/wp/v2/media?post=" . $created["draft"], [
    "cookie" => $editor,
    "headers" => [
        "X-WP-Nonce: " . $editorNonce,
        "Content-Type: image/png",
        'Content-Disposition: attachment; filename="contract-raw-draft.png"',
    ],
    "body" => file_get_contents($png),
]);
no_residue_probe("rest_raw_draft", $raw, $raw["status"] !== 201);

$before = begin();
$ajax = http("POST", BASE . "/wp-admin/async-upload.php", [
    "cookie" => $editor,
    "body" => [
        "async-upload" => new CURLFile($png, "image/png", "contract-ajax-draft.png"),
        "action" => "upload-attachment",
        "post_id" => (string) $created["draft"],
        "_wpnonce" => $mediaNonce,
    ],
]);
$ajaxDenied = $ajax["status"] !== 201 && !str_contains($ajax["body"], '"success":true') && !str_contains($ajax["body"], '"id":');
no_residue_probe("admin_ajax_draft", $ajax, $ajaxDenied);

function xmlrpc(int $postId, string $name): array
{
    global $png;
    $xml = '<?xml version="1.0"?><methodCall><methodName>wp.uploadFile</methodName><params>'
        . '<param><value><int>1</int></value></param>'
        . '<param><value><string>fixture-editor</string></value></param>'
        . '<param><value><string>' . secret("editor-password") . '</string></value></param>'
        . '<param><value><struct>'
        . '<member><name>name</name><value><string>' . $name . '</string></value></member>'
        . '<member><name>type</name><value><string>image/png</string></value></member>'
        . '<member><name>bits</name><value><base64>' . base64_encode((string) file_get_contents($png)) . '</base64></value></member>'
        . '<member><name>post_id</name><value><int>' . $postId . '</int></value></member>'
        . '</struct></value></param></params></methodCall>';
    return http("POST", BASE . "/xmlrpc.php", [
        "headers" => ["Content-Type: text/xml"],
        "body" => $xml,
    ]);
}

$before = begin();
$xmlDraft = xmlrpc($created["draft"], "contract-xml-draft.png");
no_residue_probe("xmlrpc_draft", $xmlDraft, str_contains($xmlDraft["body"], "faultCode"));
$before = begin();
$xmlPublic = xmlrpc($created["public"], "contract-xml-public.png");
no_residue_probe("xmlrpc_published_parent_not_in_hook", $xmlPublic, str_contains($xmlPublic["body"], "faultCode"));

$before = begin();
$anonymous = http("POST", BASE . "/wp-json/wp/v2/media", [
    "body" => [
        "file" => new CURLFile($png, "image/png", "contract-anonymous.png"),
        "post" => (string) $created["public"],
    ],
]);
no_residue_probe("anonymous_multipart", $anonymous, $anonymous["status"] === 401);

$before = begin();
$contributorUpload = rest_multipart($contributor, $contributorNonce, $created["public"], "contract-contributor.png");
no_residue_probe("contributor_no_upload_files", $contributorUpload, in_array($contributorUpload["status"], [400, 401, 403], true));

$allow = rest_multipart($editor, $editorNonce, $created["public"], "contract-allow-multipart.png");
$allowJson = json_decode($allow["body"], true);
$allowId = (int) ($allowJson["id"] ?? 0);
$sizes = is_array($allowJson["media_details"]["sizes"] ?? null) ? $allowJson["media_details"]["sizes"] : [];
$sizeResults = [];
foreach ($sizes as $name => $size) {
    $url = (string) ($size["source_url"] ?? "");
    $status = $url === "" ? 0 : http("GET", $url)["status"];
    $sizeResults[$name] = ["status" => $status, "width" => $size["width"] ?? null, "height" => $size["height"] ?? null];
}
$originalStatus = http("GET", (string) ($allowJson["source_url"] ?? ""))["status"];
add_probe(
    "published_upload_and_real_sizes",
    $allow["status"] === 201 && $allowId > 0 && $originalStatus === 200 && $sizes !== [] && !in_array(0, array_column($sizeResults, "status"), true) && !in_array(404, array_column($sizeResults, "status"), true),
    ["httpStatus" => $allow["status"], "attachmentId" => $allowId, "originalStatus" => $originalStatus, "sizes" => $sizeResults]
);

wp_cli(["post", "update", (string) $created["public"], "--post_status=draft"]);
$afterDraft = [];
$afterDraft["original"] = http("GET", (string) ($allowJson["source_url"] ?? ""))["status"];
foreach ($sizes as $name => $size) {
    $afterDraft[$name] = http("GET", (string) ($size["source_url"] ?? ""))["status"];
}
$stillPublic = $afterDraft !== [] && !in_array(404, $afterDraft, true) && !in_array(0, $afterDraft, true);
add_probe("published_to_draft_keeps_file_urls", $stillPublic, ["statuses" => $afterDraft]);

$delete = http("DELETE", BASE . "/wp-json/wp/v2/media/" . $allowId . "?force=true", [
    "cookie" => $editor,
    "headers" => ["X-WP-Nonce: " . $editorNonce],
]);
$gone = !in_array((string) $allowId, attachment_ids(), true);
$paths = [parse_url((string) ($allowJson["source_url"] ?? ""), PHP_URL_PATH)];
foreach ($sizes as $size) {
    $paths[] = parse_url((string) ($size["source_url"] ?? ""), PHP_URL_PATH);
}
$pathGone = true;
$pathDetail = [];
foreach ($paths as $path) {
    if (!is_string($path) || $path === "") {
        $pathGone = false;
        continue;
    }
    $onDisk = is_file(RUNTIME . $path);
    $served = serves_saved_file(BASE . $path, hash_file("sha256", $png));
    if ($onDisk || $served) {
        $pathGone = false;
    }
    $pathDetail[$path] = ["onDisk" => $onDisk, "servedImage" => $served];
}
add_probe("delete_removes_original_and_sizes", $delete["status"] === 200 && $gone && $pathGone, [
    "httpStatus" => $delete["status"],
    "attachmentGone" => $gone,
    "pathsGone" => $pathGone,
    "paths" => $pathDetail,
]);

$sentence = "Contract text regression sentence 20261110.";
$text = http("POST", BASE . "/wp-json/wp/v2/posts", [
    "cookie" => $contributor,
    "headers" => ["Content-Type: application/json", "X-WP-Nonce: " . $contributorNonce],
    "body" => json_encode(["title" => "Contract text regression", "content" => $sentence, "status" => "draft"]),
]);
$textJson = json_decode($text["body"], true);
$textId = (int) ($textJson["id"] ?? 0);
$anonDraft = http("GET", BASE . "/wp-json/wp/v2/posts/" . $textId);
$publishDenied = http("POST", BASE . "/wp-json/wp/v2/posts/" . $textId, [
    "cookie" => $contributor,
    "headers" => ["Content-Type: application/json", "X-WP-Nonce: " . $contributorNonce],
    "body" => json_encode(["status" => "publish"]),
]);
$statusAfter = trim(wp_cli(["post", "get", (string) $textId, "--field=post_status"])["stdout"]);
$editorPublish = http("POST", BASE . "/wp-json/wp/v2/posts/" . $textId, [
    "cookie" => $editor,
    "headers" => ["Content-Type: application/json", "X-WP-Nonce: " . $editorNonce],
    "body" => json_encode(["status" => "publish"]),
]);
$editorJson = json_decode($editorPublish["body"], true);
$liveUrl = (string) ($editorJson["link"] ?? "");
$anonLive = $liveUrl === "" ? ["status" => 0, "body" => ""] : http("GET", $liveUrl);
add_probe("text_contributor_editor_api", $text["status"] === 201 && $anonDraft["status"] === 401 && $publishDenied["status"] === 403 && $statusAfter === "draft" && $editorPublish["status"] === 200 && $anonLive["status"] === 200 && str_contains($anonLive["body"], $sentence), [
    "create" => $text["status"],
    "anonymousDraft" => $anonDraft["status"],
    "contributorPublish" => $publishDenied["status"],
    "statusBeforeEditor" => $statusAfter,
    "editorPublish" => $editorPublish["status"],
    "anonymousLive" => $anonLive["status"],
    "postId" => $textId,
]);

$legacy = http("GET", BASE . "/nextjs-app-router-cookies-prerender/");
add_probe("legacy_article_still_served", $legacy["status"] === 200 && str_contains($legacy["body"], "<table>") && str_contains(strtolower($legacy["body"]), "noindex"), [
    "httpStatus" => $legacy["status"],
]);

foreach (["draft", "pending", "private", "password", "public"] as $key) {
    wp_cli(["post", "delete", (string) $created[$key], "--force"]);
}
if (is_file($png)) {
    unlink($png);
}
} catch (Throwable $error) {
    add_probe("runner_exception", false, ["message" => redact($error->getMessage())]);
}

$failed = array_values(array_map(static fn ($probe) => $probe["id"], array_filter($probes, static fn ($probe) => $probe["status"] !== "PASS")));
$report = [
    "runId" => "public-media-experiment",
    "startedAt" => $startedAt,
    "finishedAt" => date(DATE_ATOM),
    "clock" => "date(DATE_ATOM) on this VM, UTC.",
    "scopeDecision" => "NOT_ADOPTED",
    "m1" => "NOT_ACCEPTED",
    "legacyMediaFailureRewritten" => false,
    "remotePreview" => "NOT_DELIVERED",
    "gitHeadAtStart" => $head,
    "worktreeAtStart" => $porcelain === "" ? [] : explode("\n", $porcelain),
    "scriptSha256" => $scriptHashes,
    "wpConfigSha256" => $configHash,
    "stagingMuPluginSha256" => $stagingHash,
    "policyRuntimeMatchesSource" => is_file(POLICY_RUNTIME) && hash_file("sha256", POLICY_RUNTIME) === $scriptHashes["scripts/wordpress/mu-plugins/public-media-contract.php"],
    "hooks" => ["wp_handle_upload_prefilter", "wp_handle_sideload_prefilter", "wp_upload_bits"],
    "xmlrpcCaveat" => "wp_upload_bits does not receive the XML-RPC parent id. This run refuses that route instead of parsing XML. A published parent on XML-RPC is not an allow path.",
    "missingFileHttp" => "On this PHP router a missing upload path is not a clean 404. WordPress answers 301 to the same path with a trailing slash, and that URL is HTML. A quarantine or delete probe passes when the file is absent and neither response is the image.",
    "dataImageHookAdded" => false,
    "quarantine" => [
        "keptOutsideWebroot" => true,
        "backupManifest" => "private quarantine manifest, mode 0600, not in git",
        "sanitizedFiles" => $second["files"],
        "rollbackCommand" => "php /workspace/scripts/wordpress/rollback-public-media.php",
    ],
    "probes" => $probes,
    "failed" => $failed,
    "contractExperiment" => $failed === [] ? "PASS" : "FAIL",
];
file_put_contents(OUT . "/report.json", json_encode($report, JSON_PRETTY_PRINT) . "\n");
echo json_encode(["contractExperiment" => $report["contractExperiment"], "failed" => $failed], JSON_PRETTY_PRINT), "\n";
exit($failed === [] ? 0 : 1);

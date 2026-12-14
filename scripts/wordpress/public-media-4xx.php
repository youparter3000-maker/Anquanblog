<?php
declare(strict_types=1);

const RUNTIME = "/workspace/wordpress-runtime";
const SECRET_DIR = "/home/ubuntu/.local/share/provisional-field-notes/wordpress";
const BASE = "http://127.0.0.1:8743";
const POLICY_SOURCE = "/workspace/scripts/wordpress/mu-plugins/public-media-contract.php";
const POLICY_RUNTIME = RUNTIME . "/wp-content/mu-plugins/public-media-contract.php";
const OUT = "/workspace/artifacts/wordpress/runs/public-media-4xx";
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
    return $text;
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

function wp_cli(array $args): array
{
    $cmd = array_merge(["php", "/tmp/wp-cli.phar", "--path=" . RUNTIME], $args);
    $process = proc_open($cmd, [0 => ["pipe", "r"], 1 => ["pipe", "w"], 2 => ["pipe", "w"]], $pipes, RUNTIME);
    if (!is_resource($process)) {
        throw new RuntimeException("wp-cli failed to start");
    }
    fclose($pipes[0]);
    $stdout = stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    return ["code" => proc_close($process), "stdout" => (string) $stdout];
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
    if (!empty($options["headers"])) {
        curl_setopt($ch, CURLOPT_HTTPHEADER, $options["headers"]);
    }
    $raw = curl_exec($ch);
    if ($raw === false) {
        $error = curl_error($ch);
        curl_close($ch);
        return ["status" => 0, "contentType" => "", "body" => redact($error)];
    }
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $type = (string) curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
    $size = (int) curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    curl_close($ch);
    return ["status" => $status, "contentType" => $type, "body" => redact(substr($raw, $size))];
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
        throw new RuntimeException("login failed for " . $user);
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

function ids(): array
{
    $result = wp_cli(["post", "list", "--post_type=attachment", "--format=ids"]);
    $values = preg_split("/\s+/", trim($result["stdout"])) ?: [];
    $values = array_values(array_filter($values, static fn ($id) => $id !== ""));
    sort($values);
    return $values;
}

function files(): array
{
    $root = RUNTIME . "/wp-content/uploads";
    $found = [];
    if (!is_dir($root)) {
        return $found;
    }
    $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS));
    foreach ($iterator as $file) {
        if ($file->isFile()) {
            $found[] = substr($file->getPathname(), strlen($root) + 1);
        }
    }
    sort($found);
    return $found;
}

function error_of(array $response): array
{
    $json = json_decode($response["body"], true);
    return [
        "httpStatus" => $response["status"],
        "code" => is_array($json) ? (string) ($json["code"] ?? "") : "",
        "message" => is_array($json) ? (string) ($json["message"] ?? "") : "",
    ];
}

$probes = [];
function add_probe(string $id, bool $ok, array $detail): void
{
    global $probes;
    $probes[] = ["id" => $id, "status" => $ok ? "PASS" : "FAIL", "detail" => $detail];
}

$head = git(["rev-parse", "HEAD"]);
$porcelain = git(["status", "--porcelain=v1"]);
$hashes = [
    "scripts/wordpress/public-media-4xx.php" => hash_file("sha256", __FILE__),
    "scripts/wordpress/mu-plugins/public-media-contract.php" => hash_file("sha256", POLICY_SOURCE),
];
$created = [];
$png = SECRET_DIR . "/experiment-4xx.png";
$bad = SECRET_DIR . "/experiment-4xx-bad.php";

try {
    foreach (PROBES as $relative) {
        if (is_file(RUNTIME . "/wp-content/uploads/" . $relative)) {
            throw new RuntimeException("quarantined probe is back in the web root");
        }
    }
    if (!copy(POLICY_SOURCE, POLICY_RUNTIME)) {
        throw new RuntimeException("policy copy failed");
    }
    $image = imagecreatetruecolor(80, 60);
    $color = imagecolorallocate($image, 20, 90, 140);
    imagefilledrectangle($image, 0, 0, 79, 59, $color);
    imagepng($image, $png);
    imagedestroy($image);
    chmod($png, 0600);
    file_put_contents($bad, "<?php echo 1;\n");
    chmod($bad, 0600);

    $editor = login("fixture-editor", "editor-password");
    $contributor = login("fixture-contributor", "contributor-password");
    $editorNonce = nonce($editor);
    $contributorNonce = nonce($contributor);
    $draft = (int) trim(wp_cli(["post", "create", "--post_type=post", "--post_status=draft", "--post_title=4xx refusal draft", "--porcelain"])["stdout"]);
    $public = (int) trim(wp_cli(["post", "create", "--post_type=post", "--post_status=publish", "--post_title=4xx allow public", "--porcelain"])["stdout"]);
    $created = [$draft, $public];

    $check = static function (string $id, array $beforeIds, array $beforeFiles, array $response, int $expectStatus, string $expectCode, ?string $expectMessage) : void {
        $afterIds = ids();
        $afterFiles = files();
        $error = error_of($response);
        $clean = array_values(array_diff($afterIds, $beforeIds)) === [] && array_values(array_diff($afterFiles, $beforeFiles)) === [];
        $messageOk = $expectMessage === null || $error["message"] === $expectMessage;
        add_probe($id, $clean && $error["httpStatus"] === $expectStatus && $error["code"] === $expectCode && $messageOk, $error + [
            "newAttachmentIds" => array_values(array_diff($afterIds, $beforeIds)),
            "newFiles" => array_values(array_diff($afterFiles, $beforeFiles)),
            "residueMeans" => "No new attachment IDs and no new files under wp-content/uploads versus the snapshot taken immediately before this request. The whole database and filesystem were not compared.",
        ]);
    };

    $before = [ids(), files()];
    $multipart = http("POST", BASE . "/wp-json/wp/v2/media", [
        "cookie" => $editor,
        "headers" => ["X-WP-Nonce: " . $editorNonce],
        "body" => ["file" => new CURLFile($png, "image/png", "contract-4xx-draft.png"), "post" => (string) $draft],
    ]);
    $check("rest_multipart_draft", $before[0], $before[1], $multipart, 403, "pfn_public_media_refused", "A file can be added only to a published post.");

    $before = [ids(), files()];
    $raw = http("POST", BASE . "/wp-json/wp/v2/media?post=" . $draft, [
        "cookie" => $editor,
        "headers" => ["X-WP-Nonce: " . $editorNonce, "Content-Type: image/png", 'Content-Disposition: attachment; filename="contract-4xx-raw.png"'],
        "body" => (string) file_get_contents($png),
    ]);
    $check("rest_raw_draft", $before[0], $before[1], $raw, 403, "pfn_public_media_refused", "A file can be added only to a published post.");

    $before = [ids(), files()];
    $anonymous = http("POST", BASE . "/wp-json/wp/v2/media", [
        "body" => ["file" => new CURLFile($png, "image/png", "contract-4xx-anon.png"), "post" => (string) $public],
    ]);
    $check("anonymous_role", $before[0], $before[1], $anonymous, 401, "rest_cannot_create", null);

    $before = [ids(), files()];
    $contributorUpload = http("POST", BASE . "/wp-json/wp/v2/media", [
        "cookie" => $contributor,
        "headers" => ["X-WP-Nonce: " . $contributorNonce],
        "body" => ["file" => new CURLFile($png, "image/png", "contract-4xx-contributor.png"), "post" => (string) $public],
    ]);
    $check("contributor_role", $before[0], $before[1], $contributorUpload, 403, "rest_cannot_create", null);

    $before = [ids(), files()];
    $fault = http("POST", BASE . "/wp-json/wp/v2/media", [
        "cookie" => $editor,
        "headers" => ["X-WP-Nonce: " . $editorNonce],
        "body" => ["file" => new CURLFile($bad, "application/x-php", "contract-4xx-bad.php"), "post" => (string) $public],
    ]);
    $faultError = error_of($fault);
    $check(
        "core_disallowed_type_stays_5xx",
        $before[0],
        $before[1],
        $fault,
        500,
        "rest_upload_unknown_error",
        null
    );
    $last = $probes[array_key_last($probes)];
    if ($last["status"] === "PASS" && pfn_message_was_remapped($faultError["message"])) {
        $probes[array_key_last($probes)]["status"] = "FAIL";
        $probes[array_key_last($probes)]["detail"]["remappedPolicyMessage"] = true;
    }

    $allow = http("POST", BASE . "/wp-json/wp/v2/media", [
        "cookie" => $editor,
        "headers" => ["X-WP-Nonce: " . $editorNonce],
        "body" => ["file" => new CURLFile($png, "image/png", "contract-4xx-allow.png"), "post" => (string) $public],
    ]);
    $allowJson = json_decode($allow["body"], true);
    $allowId = (int) ($allowJson["id"] ?? 0);
    $origin = http("GET", (string) ($allowJson["source_url"] ?? ""));
    add_probe("published_upload_201", $allow["status"] === 201 && $allowId > 0 && $origin["status"] === 200 && str_starts_with(strtolower($origin["contentType"]), "image/"), [
        "httpStatus" => $allow["status"],
        "attachmentId" => $allowId,
        "readStatus" => $origin["status"],
        "contentType" => $origin["contentType"],
    ]);
    if ($allowId > 0) {
        http("DELETE", BASE . "/wp-json/wp/v2/media/" . $allowId . "?force=true", [
            "cookie" => $editor,
            "headers" => ["X-WP-Nonce: " . $editorNonce],
        ]);
    }
} catch (Throwable $error) {
    add_probe("runner_exception", false, ["message" => redact($error->getMessage())]);
}

foreach ($created as $id) {
    if ($id > 0) {
        wp_cli(["post", "delete", (string) $id, "--force"]);
    }
}
foreach ([$png, $bad] as $path) {
    if (is_file($path)) {
        unlink($path);
    }
}

function fetch_anonymous(string $url): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HEADER => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_TIMEOUT => 20,
    ]);
    $raw = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $type = (string) curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
    $size = (int) curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    curl_close($ch);
    $raw = $raw === false ? "" : $raw;
    $header = substr($raw, 0, $size);
    $body = substr($raw, $size);
    $location = "";
    if (preg_match("/^Location:\\s*(\\S+)/mi", $header, $match) === 1) {
        $location = trim($match[1]);
    }
    return [
        "status" => $status,
        "contentType" => $type,
        "location" => $location,
        "bodySha256" => hash("sha256", $body),
        "image" => str_starts_with(strtolower($type), "image/"),
    ];
}

$quarantineDir = SECRET_DIR . "/quarantine/public-media-experiment";
$manifestPath = $quarantineDir . "/manifest.json";
$manifest = is_file($manifestPath) ? json_decode((string) file_get_contents($manifestPath), true) : null;
$dirMode = is_dir($quarantineDir) ? (fileperms($quarantineDir) & 0777) : null;
$manifestMode = is_file($manifestPath) ? (fileperms($manifestPath) & 0777) : null;
$quarantineOk = is_array($manifest) && $dirMode === 0700 && $manifestMode === 0600;
$quarantineFiles = [];
foreach (PROBES as $relative) {
    $web = RUNTIME . "/wp-content/uploads/" . $relative;
    $private = $quarantineDir . "/files/" . $relative;
    $declared = null;
    foreach (($manifest["files"] ?? []) as $row) {
        if (is_array($row) && ($row["relative"] ?? "") === $relative) {
            $declared = $row;
        }
    }
    $privatePresent = is_file($private);
    $privateMode = $privatePresent ? (fileperms($private) & 0777) : null;
    $privateHash = $privatePresent ? hash_file("sha256", $private) : "";
    $hashMatch = is_array($declared) && ($declared["sha256"] ?? "") === $privateHash && $privateHash !== "";
    $direct = fetch_anonymous(BASE . "/wp-content/uploads/" . $relative);
    $slash = fetch_anonymous(BASE . "/wp-content/uploads/" . $relative . "/");
    $nonImage = !$direct["image"] && !$slash["image"] && $direct["bodySha256"] !== $privateHash && $slash["bodySha256"] !== $privateHash;
    $recorded = $direct["status"] === 301 && $slash["status"] === 200 && str_starts_with(strtolower($slash["contentType"]), "text/html");
    $rowOk = !is_file($web) && $privatePresent && $privateMode === 0600 && $hashMatch && $nonImage && $recorded;
    $quarantineOk = $quarantineOk && $rowOk;
    $quarantineFiles[$relative] = [
        "webrootPresent" => is_file($web),
        "privatePresent" => $privatePresent,
        "privateMode" => $privateMode === null ? null : decoct($privateMode),
        "privateSha256" => $privateHash,
        "manifestSha256" => is_array($declared) ? ($declared["sha256"] ?? null) : null,
        "hashMatch" => $hashMatch,
        "direct" => ["status" => $direct["status"], "contentType" => $direct["contentType"], "location" => $direct["location"], "image" => $direct["image"]],
        "slash" => ["status" => $slash["status"], "contentType" => $slash["contentType"], "image" => $slash["image"]],
        "claimed404" => false,
    ];
}
add_probe("final_quarantine_state", $quarantineOk, [
    "capturedAfterRequests" => true,
    "directoryMode" => $dirMode === null ? null : decoct($dirMode),
    "manifestMode" => $manifestMode === null ? null : decoct($manifestMode),
    "manifestCopiedToGit" => false,
    "files" => $quarantineFiles,
    "note" => "Present state after this run. A rollback-then-quarantine sequence is not this observation. The direct response is 301 to HTML, not a 404.",
]);

function pfn_message_was_remapped(string $message): bool
{
    return in_array($message, [
        "upload_files is required",
        "A file can be added only to a published post.",
        "A file can be added only to a published post without a password.",
        "You cannot attach a file to this post.",
    ], true);
}

$failed = array_values(array_map(static fn ($probe) => $probe["id"], array_filter($probes, static fn ($probe) => $probe["status"] !== "PASS")));
$report = [
    "runId" => "public-media-4xx",
    "startedAt" => $startedAt,
    "finishedAt" => date(DATE_ATOM),
    "clock" => "date(DATE_ATOM) on this VM, UTC.",
    "scopeDecision" => "NOT_ADOPTED",
    "m1" => "NOT_ACCEPTED",
    "prior500Run" => "artifacts/wordpress/runs/public-media-experiment/report.json remains the immutable HTTP 500 observation",
    "gitHeadAtStart" => $head,
    "worktreeAtStart" => $porcelain === "" ? [] : explode("\n", $porcelain),
    "scriptSha256" => $hashes,
    "policyRuntimeMatchesSource" => is_file(POLICY_RUNTIME) && hash_file("sha256", POLICY_RUNTIME) === $hashes["scripts/wordpress/mu-plugins/public-media-contract.php"],
    "mapping" => "rest_request_after_callbacks changes only rest_upload_unknown_error and rest_upload_sideload_error when the message is one of the four policy strings and the status is 500. Other upload errors stay 500.",
    "xmlrpc" => "No XML-RPC image upload, including uploads to a public post. This run did not call XML-RPC. The previous refusal remains in public-media-experiment.",
    "dataImage" => "UNTESTED. It is distinct from text permissions. No post-text hook was added, and this run does not claim inline images are protected.",
    "missingMediaUrl" => "A missing probe URL is a 301 to HTML. It is not recorded as a 404, and this run does not clean up that redirect.",
    "residueScope" => "Denial checks compare new attachment IDs and new files under wp-content/uploads with the snapshot taken immediately before that request. They do not claim the whole database or filesystem was unchanged.",
    "adminAjax" => "The earlier admin-ajax HTTP 403 had bodyHasRefusalOrDenial false, so it did not carry a policy reason. This run does not claim that request exercised the upload policy hook.",
    "hashChain" => "The script hashes and os-exit.json are static-consistent with this runner. They are not an independent OS observation.",
    "remotePreview" => "NOT_DELIVERED. No tunnel, login, terms, or publish action.",
    "probes" => $probes,
    "failed" => $failed,
    "result" => $failed === [] ? "PASS" : "FAIL",
];
file_put_contents(OUT . "/report.json", json_encode($report, JSON_PRETTY_PRINT) . "\n");
echo json_encode(["result" => $report["result"], "failed" => $failed], JSON_PRETTY_PRINT), "\n";
exit($failed === [] ? 0 : 1);

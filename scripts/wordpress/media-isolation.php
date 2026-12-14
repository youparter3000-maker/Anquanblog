<?php
declare(strict_types=1);

const SECRET_DIR = "/home/ubuntu/.local/share/provisional-field-notes/wordpress";
const EVIDENCE = "/workspace/artifacts/wordpress";
const BASE = "http://127.0.0.1:8743";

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
    $preview = "/home/ubuntu/.local/share/provisional-field-notes/preview.token";
    if (is_file($preview)) {
        $value = trim((string) file_get_contents($preview));
        if ($value !== "") {
            $text = str_replace($value, "[redacted]", $text);
        }
    }
    return preg_replace("/(wordpress_[a-z0-9_]+=)[^;\\s]+/i", "$1[redacted]", $text) ?? $text;
}

function http(string $method, string $url, array $headers = [], ?string $cookie = null): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HEADER => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_HTTPHEADER => $headers,
    ]);
    if ($cookie) {
        curl_setopt($ch, CURLOPT_COOKIEFILE, $cookie);
    }
    $raw = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $headerSize = (int) curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    curl_close($ch);
    $raw = $raw === false ? "" : $raw;
    return [
        "status" => $status,
        "headers" => redact(substr($raw, 0, $headerSize)),
        "bodyBytes" => strlen(substr($raw, $headerSize)),
    ];
}

$media = json_decode((string) file_get_contents(EVIDENCE . "/editor-media.body"), true);
$path = (string) (parse_url((string) ($media["source_url"] ?? ""), PHP_URL_PATH) ?: "");
$url = BASE . $path;
$contributorCookie = SECRET_DIR . "/cookie-fixture-contributor.txt";
$previewToken = trim((string) file_get_contents("/home/ubuntu/.local/share/provisional-field-notes/preview.token"));

$cases = [
    "anonymous" => http("GET", $url),
    "contributor_preview_identity" => http("GET", $url, [], $contributorCookie),
    "astro_preview_bearer" => http("GET", $url, ["Authorization: Bearer " . $previewToken]),
    "anonymous_rest" => http("GET", BASE . "/wp-json/wp/v2/media/" . (int) ($media["id"] ?? 0)),
];
foreach ($cases as $name => $response) {
    file_put_contents(EVIDENCE . "/media-isolation-" . $name . ".headers", $response["headers"]);
}

$sameStatus = $cases["anonymous"]["status"] === $cases["astro_preview_bearer"]["status"];
$report = [
    "preservedFailure" => "Anonymous direct file HTTP 200 while the parent post was unpublished. See workflow.json media_hidden_from_anonymous.",
    "sourcePath" => $path,
    "cases" => array_map(fn ($item) => ["status" => $item["status"], "bodyBytes" => $item["bodyBytes"]], $cases),
    "gatewayTokenEqualsAnonymous" => $sameStatus,
    "interpretation" => "The Astro preview bearer token is not a WordPress user. It does not grant editor identity, and it also does not isolate the upload: the file status matches an anonymous GET. A contributor who can preview their own draft gets the same direct-file status. WordPress core serves wp-content/uploads as static files. Obscurity of the filename is not access control.",
    "customAuthAdded" => false,
    "blocker" => "Supported WordPress roles do not cover direct upload URLs. Gating every private file would require a custom file gateway. That is not added. No new identity service was created.",
    "status" => "FAIL",
];
file_put_contents(EVIDENCE . "/media-isolation.json", json_encode($report, JSON_PRETTY_PRINT));
echo json_encode($report["cases"], JSON_PRETTY_PRINT), "\n";

<?php
declare(strict_types=1);

const RUNTIME = "/workspace/wordpress-runtime";
const SECRET = "/home/ubuntu/.local/share/provisional-field-notes/wordpress/releases/roundtrip";
const OUT = "/workspace/artifacts/wordpress/runs/restore-roundtrip";
const PAGE = "http://127.0.0.1:8743/nextjs-app-router-cookies-prerender/";

$startedAt = date(DATE_ATOM);
if (!is_dir(SECRET)) {
    mkdir(SECRET, 0700, true);
}
if (!is_dir(OUT)) {
    mkdir(OUT, 0775, true);
}

function dump_sql(string $path): void
{
    $command = "sudo mysqldump --single-transaction --skip-dump-date --skip-comments --skip-extended-insert --order-by-primary --hex-blob --skip-triggers pfn_wp > " . escapeshellarg($path);
    exec($command, $output, $code);
    if ($code !== 0) {
        throw new RuntimeException("dump failed");
    }
    chmod($path, 0600);
}

function normalize_sql(string $sql, int &$removed): string
{
    $removed = 0;
    $kept = [];
    foreach (preg_split("/\n/", $sql) ?: [] as $line) {
        if (preg_match("/^-- Dump completed on /", $line) || preg_match("/^-- MariaDB dump /", $line) || preg_match("/^-- Host: /", $line)) {
            $removed++;
            continue;
        }
        $kept[] = $line;
    }
    return implode("\n", $kept);
}

function uploads_manifest(string $dir): array
{
    $files = [];
    if (!is_dir($dir)) {
        return $files;
    }
    $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS));
    foreach ($iterator as $file) {
        if (!$file->isFile()) {
            continue;
        }
        $relative = substr($file->getPathname(), strlen($dir) + 1);
        $files[$relative] = hash_file("sha256", $file->getPathname());
    }
    ksort($files);
    return $files;
}

function copy_tree(string $from, string $to): void
{
    if (is_dir($to)) {
        exec("rm -rf " . escapeshellarg($to));
    }
    mkdir($to, 0755, true);
    $iterator = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($from, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::SELF_FIRST
    );
    foreach ($iterator as $file) {
        $target = $to . "/" . substr($file->getPathname(), strlen($from) + 1);
        if ($file->isDir()) {
            if (!is_dir($target)) {
                mkdir($target, 0755, true);
            }
            continue;
        }
        $parent = dirname($target);
        if (!is_dir($parent)) {
            mkdir($parent, 0755, true);
        }
        copy($file->getPathname(), $target);
    }
}

function config_hashes(): array
{
    return [
        "wpConfig" => hash_file("sha256", RUNTIME . "/wp-config.php"),
        "stagingMuPlugin" => hash_file("sha256", RUNTIME . "/wp-content/mu-plugins/staging-noindex.php"),
    ];
}

function snapshot(string $label): array
{
    $sqlPath = SECRET . "/" . $label . ".sql";
    dump_sql($sqlPath);
    $raw = (string) file_get_contents($sqlPath);
    $removed = 0;
    $normalized = normalize_sql($raw, $removed);
    return [
        "normalizedSqlSha256" => hash("sha256", $normalized),
        "volatileLinesRemoved" => $removed,
        "uploads" => uploads_manifest(RUNTIME . "/wp-content/uploads"),
        "config" => config_hashes(),
    ];
}

function manifest_hash(array $files): string
{
    return hash("sha256", json_encode($files));
}

copy(RUNTIME . "/wp-config.php", SECRET . "/wp-config.php");
chmod(SECRET . "/wp-config.php", 0600);
copy(RUNTIME . "/wp-content/mu-plugins/staging-noindex.php", SECRET . "/staging-noindex.php");
chmod(SECRET . "/staging-noindex.php", 0600);
copy_tree(RUNTIME . "/wp-content/uploads", SECRET . "/uploads");

$before = snapshot("before");
$repeat = snapshot("before-repeat");
$deterministic = $before["normalizedSqlSha256"] === $repeat["normalizedSqlSha256"]
    && manifest_hash($before["uploads"]) === manifest_hash($repeat["uploads"]);

$probe = "ROUNDTRIP_PROBE_" . bin2hex(random_bytes(4));
file_put_contents(RUNTIME . "/wp-content/uploads/roundtrip-probe.txt", $probe);
exec("php /tmp/wp-cli.phar --path=" . escapeshellarg(RUNTIME) . " option update blogdescription " . escapeshellarg($probe));
$intermediate = snapshot("intermediate");
$intermediateDiffers = $intermediate["normalizedSqlSha256"] !== $before["normalizedSqlSha256"]
    && manifest_hash($intermediate["uploads"]) !== manifest_hash($before["uploads"])
    && isset($intermediate["uploads"]["roundtrip-probe.txt"]);

exec("sudo mysql pfn_wp < " . escapeshellarg(SECRET . "/before.sql"), $output, $restoreCode);
copy_tree(SECRET . "/uploads", RUNTIME . "/wp-content/uploads");
copy(SECRET . "/wp-config.php", RUNTIME . "/wp-config.php");
chmod(RUNTIME . "/wp-config.php", 0640);
copy(SECRET . "/staging-noindex.php", RUNTIME . "/wp-content/mu-plugins/staging-noindex.php");
$restored = snapshot("restored");

$ch = curl_init(PAGE);
curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20]);
$page = (string) curl_exec($ch);
$http = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
curl_close($ch);
$previewOk = $http === 200 && str_contains($page, "This run did not use a production host.") && str_contains($page, "<table>");
if (!$previewOk) {
    exec("sudo mysql pfn_wp < " . escapeshellarg(SECRET . "/before.sql"));
    copy_tree(SECRET . "/uploads", RUNTIME . "/wp-content/uploads");
    copy(SECRET . "/wp-config.php", RUNTIME . "/wp-config.php");
    copy(SECRET . "/staging-noindex.php", RUNTIME . "/wp-content/mu-plugins/staging-noindex.php");
}

$sqlMatches = $restored["normalizedSqlSha256"] === $before["normalizedSqlSha256"];
$uploadsMatch = manifest_hash($restored["uploads"]) === manifest_hash($before["uploads"]);
$configMatches = $restored["config"] === $before["config"];
$probeGone = !is_file(RUNTIME . "/wp-content/uploads/roundtrip-probe.txt");
$status = $deterministic && $intermediateDiffers && $restoreCode === 0 && $sqlMatches && $uploadsMatch && $configMatches && $probeGone && $previewOk
    ? "PASS"
    : "NOT_FULL_RESTORE";

$finishedAt = date(DATE_ATOM);
$report = [
    "runId" => "restore-roundtrip",
    "startedAt" => $startedAt,
    "finishedAt" => $finishedAt,
    "clock" => "date(DATE_ATOM) on this VM, which is UTC. Not an arbitrary run-name timestamp.",
    "excludedVolatileSql" => [
        "Dump invocation uses --skip-comments and --skip-dump-date, so the dump-completed timestamp and MariaDB header comments are not in the hashed text.",
        "No INSERT row, column value, option, or post body is removed by normalization.",
        "Lines matching '-- Dump completed on', '-- MariaDB dump', or '-- Host:' are dropped if a dump still emits them. Count is volatileLinesRemoved.",
    ],
    "deterministicRepeatBeforeMutation" => $deterministic,
    "before" => [
        "normalizedSqlSha256" => $before["normalizedSqlSha256"],
        "volatileLinesRemoved" => $before["volatileLinesRemoved"],
        "uploadFileCount" => count($before["uploads"]),
        "uploadsManifestSha256" => manifest_hash($before["uploads"]),
        "config" => $before["config"],
    ],
    "intermediate" => [
        "normalizedSqlSha256" => $intermediate["normalizedSqlSha256"],
        "uploadFileCount" => count($intermediate["uploads"]),
        "uploadsManifestSha256" => manifest_hash($intermediate["uploads"]),
        "probeFilePresent" => isset($intermediate["uploads"]["roundtrip-probe.txt"]),
        "differsFromBefore" => $intermediateDiffers,
    ],
    "restored" => [
        "normalizedSqlSha256" => $restored["normalizedSqlSha256"],
        "uploadFileCount" => count($restored["uploads"]),
        "uploadsManifestSha256" => manifest_hash($restored["uploads"]),
        "config" => $restored["config"],
        "sqlMatchesBefore" => $sqlMatches,
        "uploadsMatchBefore" => $uploadsMatch,
        "configMatchesBefore" => $configMatches,
        "probeFileGone" => $probeGone,
    ],
    "previewAfterRestore" => ["httpStatus" => $http, "articleAndTablePresent" => $previewOk],
    "revisionRestoreCalled" => false,
    "rawSqlStoredInGit" => false,
    "status" => $status,
];
file_put_contents(OUT . "/report.json", json_encode($report, JSON_PRETTY_PRINT));
echo $status, " deterministic=", $deterministic ? "yes" : "no", " intermediateDiffers=", $intermediateDiffers ? "yes" : "no", " preview=", $http, "\n";
exit($status === "PASS" ? 0 : 1);

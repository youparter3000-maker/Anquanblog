<?php
declare(strict_types=1);

const RUNTIME = "/workspace/wordpress-runtime";
const SECRET = "/home/ubuntu/.local/share/provisional-field-notes/wordpress/quarantine/public-media-experiment";
const POLICY = RUNTIME . "/wp-content/mu-plugins/public-media-contract.php";

if (!is_file(SECRET . "/manifest.json")) {
    fwrite(STDERR, "no quarantine manifest\n");
    exit(1);
}
$manifest = json_decode((string) file_get_contents(SECRET . "/manifest.json"), true);
if (!is_array($manifest["files"] ?? null)) {
    fwrite(STDERR, "manifest has no files\n");
    exit(1);
}
foreach ($manifest["files"] as $file) {
    $relative = (string) ($file["relative"] ?? "");
    $backup = SECRET . "/files/" . $relative;
    $target = RUNTIME . "/wp-content/uploads/" . $relative;
    if ($relative === "" || str_contains($relative, "..") || !is_file($backup)) {
        fwrite(STDERR, "backup missing\n");
        exit(1);
    }
    if (hash_file("sha256", $backup) !== (string) ($file["sha256"] ?? "")) {
        fwrite(STDERR, "backup hash mismatch\n");
        exit(1);
    }
    $parent = dirname($target);
    if (!is_dir($parent)) {
        mkdir($parent, 0755, true);
    }
    if (!copy($backup, $target)) {
        fwrite(STDERR, "restore copy failed\n");
        exit(1);
    }
    chmod($target, 0644);
}
if (is_file(POLICY)) {
    unlink(POLICY);
}
echo "restored\n";

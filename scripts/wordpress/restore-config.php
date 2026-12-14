<?php
declare(strict_types=1);

const SECRET = "/home/ubuntu/.local/share/provisional-field-notes/wordpress/releases/config-a";
const RUNTIME = "/workspace/wordpress-runtime";
const EVIDENCE = "/workspace/artifacts/wordpress/restore-sql-media-config.json";

function sha_file(string $path): string
{
    return hash_file("sha256", $path);
}

if (!is_dir(SECRET)) {
    mkdir(SECRET, 0700, true);
}
exec("sudo mysqldump --single-transaction --skip-dump-date pfn_wp > " . escapeshellarg(SECRET . "/database.sql"), $o, $code);
if ($code !== 0) {
    throw new RuntimeException("dump failed");
}
chmod(SECRET . "/database.sql", 0600);
exec("tar -cf " . escapeshellarg(SECRET . "/uploads.tar") . " -C " . escapeshellarg(RUNTIME . "/wp-content") . " uploads");
chmod(SECRET . "/uploads.tar", 0600);
copy(RUNTIME . "/wp-config.php", SECRET . "/wp-config.php");
chmod(SECRET . "/wp-config.php", 0600);
copy(RUNTIME . "/wp-content/mu-plugins/staging-noindex.php", SECRET . "/staging-noindex.php");
chmod(SECRET . "/staging-noindex.php", 0600);

$before = [
    "database" => sha_file(SECRET . "/database.sql"),
    "uploads" => sha_file(SECRET . "/uploads.tar"),
    "wpConfig" => sha_file(SECRET . "/wp-config.php"),
    "stagingConfig" => sha_file(SECRET . "/staging-noindex.php"),
];

file_put_contents(RUNTIME . "/wp-content/uploads/config-restore-probe.txt", "not-in-release");
exec("php /tmp/wp-cli.phar --path=" . RUNTIME . " option update blogdescription TAMPERED_DESCRIPTION");

exec("sudo mysql pfn_wp < " . escapeshellarg(SECRET . "/database.sql"), $o, $restoreCode);
exec("rm -rf " . escapeshellarg(RUNTIME . "/wp-content/uploads"));
exec("tar -xf " . escapeshellarg(SECRET . "/uploads.tar") . " -C " . escapeshellarg(RUNTIME . "/wp-content"));
copy(SECRET . "/wp-config.php", RUNTIME . "/wp-config.php");
chmod(RUNTIME . "/wp-config.php", 0640);
copy(SECRET . "/staging-noindex.php", RUNTIME . "/wp-content/mu-plugins/staging-noindex.php");

$after = [
    "databaseReloadExit" => $restoreCode,
    "wpConfig" => sha_file(RUNTIME . "/wp-config.php"),
    "stagingConfig" => sha_file(RUNTIME . "/wp-content/mu-plugins/staging-noindex.php"),
    "probeFileGone" => !is_file(RUNTIME . "/wp-content/uploads/config-restore-probe.txt"),
];
$description = trim((string) shell_exec("php /tmp/wp-cli.phar --path=" . escapeshellarg(RUNTIME) . " option get blogdescription"));
$report = [
    "method" => "mysqldump plus uploads archive plus copies of wp-config.php and the staging mu-plugin",
    "revisionRestoreCalled" => false,
    "note" => "wp_restore_post_revision was not used. A revision would rewrite one post's fields and would leave wp-config, the mu-plugin, and extra upload files unchanged.",
    "before" => $before,
    "after" => $after,
    "descriptionAfterRestore" => $description,
    "configMatches" => $before["wpConfig"] === $after["wpConfig"] && $before["stagingConfig"] === $after["stagingConfig"],
    "status" => $restoreCode === 0 && $after["probeFileGone"] && $description !== "TAMPERED_DESCRIPTION" && $before["wpConfig"] === $after["wpConfig"] ? "PASS" : "FAIL",
];
file_put_contents(EVIDENCE, json_encode($report, JSON_PRETTY_PRINT));
echo $report["status"], " description=", $description, "\n";

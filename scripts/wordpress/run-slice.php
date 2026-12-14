<?php
declare(strict_types=1);

const SECRET_DIR = "/home/ubuntu/.local/share/provisional-field-notes/wordpress";
const RUNTIME = "/workspace/wordpress-runtime";
const EVIDENCE = "/workspace/artifacts/wordpress";
const REPO = "/workspace";
const BASE = "http://127.0.0.1:8743";
const WP_CLI = "/tmp/wp-cli.phar";
const TARBALL = "/tmp/wordpress.tar.gz";

if (!is_dir(SECRET_DIR)) {
    mkdir(SECRET_DIR, 0700, true);
}
chmod(SECRET_DIR, 0700);
if (!is_dir(EVIDENCE)) {
    mkdir(EVIDENCE, 0775, true);
}

function secret(string $name): string
{
    $path = SECRET_DIR . "/" . $name;
    if (!is_file($path)) {
        file_put_contents($path, bin2hex(random_bytes(24)));
        chmod($path, 0600);
    }
    chmod($path, 0600);
    $value = trim((string) file_get_contents($path));
    if ($value === "") {
        throw new RuntimeException("missing secret file");
    }
    return $value;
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
    $text = preg_replace("/(wordpress_[a-z0-9_]+=)[^;\\s]+/i", "$1[redacted]", $text) ?? $text;
    $text = preg_replace("/(X-WP-Nonce:\\s*)\\S+/i", "$1[redacted]", $text) ?? $text;
    return $text;
}

function note(string $message): void
{
    fwrite(STDOUT, redact($message) . "\n");
}

function wp_cli(array $args, ?string $stdinSecret = null): array
{
    $cmd = array_merge(["php", WP_CLI, "--path=" . RUNTIME], $args);
    $descriptors = [0 => ["pipe", "r"], 1 => ["pipe", "w"], 2 => ["pipe", "w"]];
    $process = proc_open($cmd, $descriptors, $pipes, RUNTIME);
    if (!is_resource($process)) {
        throw new RuntimeException("could not start wp-cli");
    }
    if ($stdinSecret !== null) {
        fwrite($pipes[0], $stdinSecret . "\n");
    }
    fclose($pipes[0]);
    $stdout = stream_get_contents($pipes[1]);
    $stderr = stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    $code = proc_close($process);
    return ["code" => $code, "stdout" => (string) $stdout, "stderr" => (string) $stderr];
}

function sudo_sql(string $sql): void
{
    $file = SECRET_DIR . "/statement.sql";
    file_put_contents($file, $sql);
    chmod($file, 0600);
    $command = "sudo mysql --protocol=socket < " . escapeshellarg($file);
    exec($command, $output, $code);
    unlink($file);
    if ($code !== 0) {
        throw new RuntimeException("database statement failed with code " . $code);
    }
}

function http(string $method, string $path, array $options = []): array
{
    $url = str_starts_with($path, "http") ? $path : BASE . $path;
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
    if (isset($options["body"])) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $options["body"]);
    }
    if ($headers) {
        curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
    }
    $raw = curl_exec($ch);
    if ($raw === false) {
        $error = curl_error($ch);
        curl_close($ch);
        return ["status" => 0, "headers" => "", "body" => redact($error)];
    }
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $headerSize = (int) curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    curl_close($ch);
    return [
        "status" => $status,
        "headers" => redact(substr($raw, 0, $headerSize)),
        "body" => redact(substr($raw, $headerSize)),
    ];
}

function save_http(string $name, array $response): void
{
    file_put_contents(EVIDENCE . "/$name.headers", $response["headers"]);
    file_put_contents(EVIDENCE . "/$name.body", $response["body"]);
}

function login(string $user, string $secretName): string
{
    $jar = SECRET_DIR . "/cookie-" . $user . ".txt";
    if (is_file($jar)) {
        unlink($jar);
    }
    touch($jar);
    chmod($jar, 0600);
    http("GET", "/wp-login.php", ["cookie" => $jar]);
    $response = http("POST", "/wp-login.php", [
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
    save_http("login-" . $user, $response);
    if ($response["status"] !== 302 || !str_contains($response["headers"], "wp-admin")) {
        throw new RuntimeException("login failed for " . $user . " status " . $response["status"]);
    }
    return $jar;
}

function nonce(string $jar): string
{
    $response = http("GET", "/wp-admin/admin-ajax.php?action=rest-nonce", ["cookie" => $jar]);
    $value = trim($response["body"]);
    if ($response["status"] !== 200 || $value === "" || $value === "0") {
        throw new RuntimeException("nonce request failed");
    }
    return $value;
}

function markdown_to_html(string $markdown): string
{
    $markdown = preg_replace("/^---\\n.*?\\n---\\n/s", "", $markdown) ?? $markdown;
    $lines = preg_split("/\\n/", $markdown) ?: [];
    $html = [];
    $paragraph = [];
    $count = count($lines);
    $index = 0;
    $flush = function () use (&$paragraph, &$html): void {
        if (!$paragraph) {
            return;
        }
        $html[] = "<p>" . inline(implode(" ", $paragraph)) . "</p>";
        $paragraph = [];
    };
    while ($index < $count) {
        $line = $lines[$index];
        if (str_starts_with($line, "```")) {
            $flush();
            $code = [];
            $index++;
            while ($index < $count && !str_starts_with($lines[$index], "```")) {
                $code[] = $lines[$index];
                $index++;
            }
            $html[] = "<pre><code>" . htmlspecialchars(implode("\n", $code), ENT_QUOTES) . "</code></pre>";
            $index++;
            continue;
        }
        if (str_starts_with(trim($line), "|")) {
            $flush();
            $table = [];
            while ($index < $count && str_starts_with(trim($lines[$index]), "|")) {
                $table[] = trim($lines[$index]);
                $index++;
            }
            $html[] = markdown_table($table);
            continue;
        }
        if (trim($line) === "") {
            $flush();
            $index++;
            continue;
        }
        if (preg_match("/^(#{1,6})\\s+(.*)$/", $line, $match)) {
            $flush();
            $level = strlen($match[1]);
            $html[] = "<h$level>" . inline($match[2]) . "</h$level>";
            $index++;
            continue;
        }
        $paragraph[] = trim($line);
        $index++;
    }
    $flush();
    return implode("\n", $html);
}

function markdown_table(array $lines): string
{
    $rows = [];
    foreach ($lines as $line) {
        $cells = array_map("trim", explode("|", trim($line, "|")));
        $isRule = $cells !== [] && array_reduce($cells, fn ($carry, $cell) => $carry && preg_match("/^:?-{3,}:?$/", $cell) === 1, true);
        if ($isRule) {
            continue;
        }
        $rows[] = $cells;
    }
    if ($rows === []) {
        return "";
    }
    $html = "<div class=\"table-scroll\"><table><thead><tr>";
    foreach ($rows[0] as $cell) {
        $html .= "<th>" . inline($cell) . "</th>";
    }
    $html .= "</tr></thead><tbody>";
    for ($row = 1, $rowCount = count($rows); $row < $rowCount; $row++) {
        $html .= "<tr>";
        foreach ($rows[$row] as $cell) {
            $html .= "<td>" . inline($cell) . "</td>";
        }
        $html .= "</tr>";
    }
    return $html . "</tbody></table></div>";
}

function inline(string $text): string
{
    $text = htmlspecialchars($text, ENT_QUOTES);
    $text = preg_replace("/`([^`]+)`/", "<code>$1</code>", $text) ?? $text;
    $text = preg_replace("/!\\[([^\\]]*)\\]\\(([^)]+)\\)/", '<img alt="$1" src="$2">', $text) ?? $text;
    $text = preg_replace("/\\[([^\\]]+)\\]\\(([^)]+)\\)/", '<a href="$2">$1</a>', $text) ?? $text;
    return $text;
}

function content_hash(): string
{
    $result = wp_cli(["post", "get", "1", "--field=post_content"]);
    return hash("sha256", $result["stdout"]);
}

function slice_main(): void
{
note("preparing database and files");
$dbPassword = secret("db-password");
$adminPassword = secret("admin-password");
$contributorPassword = secret("contributor-password");
$editorPassword = secret("editor-password");

if (!is_file(RUNTIME . "/wp-includes/version.php")) {
    $tmp = sys_get_temp_dir() . "/wordpress-extract-" . bin2hex(random_bytes(4));
    mkdir($tmp);
    exec("tar -xzf " . escapeshellarg(TARBALL) . " -C " . escapeshellarg($tmp), $output, $code);
    if ($code !== 0) {
        throw new RuntimeException("wordpress extract failed");
    }
    if (is_dir(RUNTIME)) {
        exec("rm -rf " . escapeshellarg(RUNTIME));
    }
    rename($tmp . "/wordpress", RUNTIME);
}

sudo_sql(
    "CREATE DATABASE IF NOT EXISTS pfn_wp CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;\n" .
    "CREATE USER IF NOT EXISTS 'pfn_wp'@'127.0.0.1' IDENTIFIED BY '" . $dbPassword . "';\n" .
    "ALTER USER 'pfn_wp'@'127.0.0.1' IDENTIFIED BY '" . $dbPassword . "';\n" .
    "GRANT ALL PRIVILEGES ON pfn_wp.* TO 'pfn_wp'@'127.0.0.1';\n" .
    "FLUSH PRIVILEGES;\n"
);

if (!is_file(RUNTIME . "/wp-config.php")) {
    $created = wp_cli([
        "config", "create",
        "--dbname=pfn_wp",
        "--dbuser=pfn_wp",
        "--dbhost=127.0.0.1",
        "--skip-check",
        "--prompt=dbpass",
    ], $dbPassword);
    if ($created["code"] !== 0) {
        throw new RuntimeException("config create failed " . redact($created["stderr"]));
    }
    $config = (string) file_get_contents(RUNTIME . "/wp-config.php");
    $extra = "define('AUTOMATIC_UPDATER_DISABLED', true);\ndefine('WP_AUTO_UPDATE_CORE', false);\ndefine('DISALLOW_FILE_EDIT', true);\ndefine('WP_ENVIRONMENT_TYPE', 'local');\n";
    $config = str_replace("/* That's all, stop editing!", $extra . "\n/* That's all, stop editing!", $config);
    file_put_contents(RUNTIME . "/wp-config.php", $config);
    chmod(RUNTIME . "/wp-config.php", 0640);
}

$installed = wp_cli(["core", "is-installed"]);
if ($installed["code"] !== 0) {
    $install = wp_cli([
        "core", "install",
        "--url=" . BASE,
        "--title=Provisional Field Notes",
        "--admin_user=fixture-admin",
        "--admin_email=fixture-admin@origin.invalid",
        "--skip-email",
        "--prompt=admin_password",
    ], $adminPassword);
    if ($install["code"] !== 0) {
        throw new RuntimeException("core install failed " . redact($install["stderr"] . $install["stdout"]));
    }
}

copy(REPO . "/scripts/wordpress/router.php", RUNTIME . "/router.php");
if (!is_dir(RUNTIME . "/wp-content/mu-plugins")) {
    mkdir(RUNTIME . "/wp-content/mu-plugins", 0755, true);
}
copy(
    REPO . "/scripts/wordpress/mu-plugins/staging-noindex.php",
    RUNTIME . "/wp-content/mu-plugins/staging-noindex.php"
);

foreach ([
    ["fixture-contributor", "contributor-password", "contributor", "Fixture contributor"],
    ["fixture-editor", "editor-password", "editor", "Fixture editor"],
] as [$user, $secretName, $role, $display]) {
    $exists = wp_cli(["user", "get", $user, "--field=ID"]);
    if ($exists["code"] !== 0) {
        $made = wp_cli([
            "user", "create", $user, $user . "@origin.invalid",
            "--role=" . $role,
            "--display_name=" . $display,
            "--prompt=user_pass",
        ], secret($secretName));
        if ($made["code"] !== 0) {
            throw new RuntimeException("user create failed for " . $user . " " . redact($made["stderr"]));
        }
    }
}

wp_cli(["rewrite", "structure", "/%postname%/", "--hard"]);
wp_cli(["option", "update", "blog_public", "1"]);
wp_cli(["option", "update", "blogdescription", "Provisional staging copy. Loopback only. Not the production domain."]);

$markdown = (string) file_get_contents(REPO . "/src/content/articles/nextjs-app-router-cookies-prerender.md");
$provenance = "<p>The experiment byline remains the organizational editorial record. The WordPress accounts in this slice are fixture roles for access tests, not expert identities.</p>\n";
$html = $provenance . markdown_to_html($markdown);
file_put_contents(SECRET_DIR . "/article.html", $html);
chmod(SECRET_DIR . "/article.html", 0600);
$contributorId = trim(wp_cli(["user", "get", "fixture-contributor", "--field=ID"])["stdout"]);
$existing = trim(wp_cli(["post", "list", "--name=nextjs-app-router-cookies-prerender", "--field=ID", "--post_status=any"])["stdout"]);
if ($existing === "") {
    $import = wp_cli([
        "post", "create",
        "--post_title=What next build prints when a page calls cookies()",
        "--post_name=nextjs-app-router-cookies-prerender",
        "--post_status=draft",
        "--post_author=" . $contributorId,
        "--post_excerpt=On Next.js 16.4.5 with Cache Components left at the scaffold default, cookies() outside Suspense fails the production build. The same read inside Suspense is a partial prerender.",
        "--comment_status=closed",
        "--porcelain",
        SECRET_DIR . "/article.html",
    ]);
    if ($import["code"] !== 0) {
        throw new RuntimeException("post create failed " . redact($import["stderr"]));
    }
    $postId = trim($import["stdout"]);
} else {
    $postId = $existing;
}
file_put_contents(EVIDENCE . "/post-id.txt", $postId);

$version = trim(wp_cli(["core", "version"])["stdout"]);
$php = PHP_VERSION;
$maria = trim((string) shell_exec("mariadb --version"));
file_put_contents(EVIDENCE . "/versions.json", json_encode([
    "wordpress" => $version,
    "php" => $php,
    "mariadb" => $maria,
    "wpCli" => trim(wp_cli(["cli", "version"])["stdout"]),
    "tarballSha256" => trim((string) shell_exec("sha256sum " . escapeshellarg(TARBALL) . " | awk '{print $1}'")),
    "bind" => "127.0.0.1:8743",
    "roles" => [
        "fixture-contributor" => "contributor",
        "fixture-editor" => "editor",
    ],
    "roleModel" => "Contributor has edit_posts and does not have publish_posts. Author would have publish_posts for their own posts, so Author is not used. Editor has publish_posts and edit_others_posts.",
    "pluginsInstalledFromDirectory" => 0,
    "automaticUpdates" => false,
], JSON_PRETTY_PRINT));

note("wordpress files ready post " . $postId);
}

if (realpath((string) ($_SERVER["SCRIPT_FILENAME"] ?? "")) === __FILE__) {
    slice_main();
}

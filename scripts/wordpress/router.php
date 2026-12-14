<?php
$root = __DIR__;
$uri = urldecode(parse_url($_SERVER["REQUEST_URI"] ?? "/", PHP_URL_PATH) ?? "/");
$rootReal = realpath($root);
$candidate = ($rootReal && $uri !== "") ? realpath($root . $uri) : false;
if ($uri !== "/" && $candidate && $rootReal && str_starts_with($candidate, $rootReal)) {
    if (is_file($candidate)) {
        return false;
    }
    if (is_dir($candidate)) {
        $index = $candidate . DIRECTORY_SEPARATOR . "index.php";
        if (is_file($index)) {
            $relative = substr($index, strlen($rootReal));
            $relative = "/" . ltrim(str_replace(DIRECTORY_SEPARATOR, "/", $relative), "/");
            $_SERVER["SCRIPT_NAME"] = $relative;
            $_SERVER["PHP_SELF"] = $relative;
            $_SERVER["SCRIPT_FILENAME"] = $index;
            require $index;
            return true;
        }
    }
}
require $root . "/index.php";

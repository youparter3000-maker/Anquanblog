<?php
/**
 * The Dev Tunnels relay connects to this port with Host "localhost:8743".
 * WordPress then builds redirect_to from that host and every other URL from
 * the stored http://127.0.0.1:8743 address. For that relay host only, this
 * request uses the fixed public preview origin. The database is not changed.
 * Remove this file to roll back.
 */

function pfn_preview_public_origin(): string
{
    return "https://vtml0t7p-8743.use.devtunnels.ms";
}

function pfn_is_tunnel_relay_host(): bool
{
    $host = strtolower((string) ($_SERVER["HTTP_HOST"] ?? ""));
    return $host === "localhost:8743" || $host === "localhost";
}

function pfn_rewrite_preview_url(string $url): string
{
    if (!pfn_is_tunnel_relay_host()) {
        return $url;
    }
    $origin = pfn_preview_public_origin();
    $encoded = rawurlencode($origin);
    foreach (["https://127.0.0.1:8743", "http://127.0.0.1:8743", "https://localhost:8743", "http://localhost:8743"] as $from) {
        $url = str_replace($from, $origin, $url);
        $url = str_replace(rawurlencode($from), $encoded, $url);
    }
    return $url;
}

if (pfn_is_tunnel_relay_host()) {
    $_SERVER["HTTPS"] = "on";
}

add_filter("pre_option_home", static function ($pre) {
    return pfn_is_tunnel_relay_host() ? pfn_preview_public_origin() : $pre;
});
add_filter("pre_option_siteurl", static function ($pre) {
    return pfn_is_tunnel_relay_host() ? pfn_preview_public_origin() : $pre;
});

add_filter("redirect_canonical", static function ($redirect) {
    if (pfn_is_tunnel_relay_host()) {
        return false;
    }
    return $redirect;
});

add_filter("wp_redirect", static function ($location) {
    return is_string($location) ? pfn_rewrite_preview_url($location) : $location;
});
add_filter("login_url", static function ($login) {
    return pfn_rewrite_preview_url((string) $login);
});

foreach (["content_url", "plugins_url", "includes_url", "home_url", "site_url", "admin_url"] as $pfnUrlHook) {
    add_filter($pfnUrlHook, static function ($url) {
        return is_string($url) ? pfn_rewrite_preview_url($url) : $url;
    });
}

add_filter("upload_dir", static function ($dirs) {
    if (!pfn_is_tunnel_relay_host() || !is_array($dirs)) {
        return $dirs;
    }
    foreach (["url", "baseurl"] as $key) {
        if (isset($dirs[$key]) && is_string($dirs[$key])) {
            $dirs[$key] = pfn_rewrite_preview_url($dirs[$key]);
        }
    }
    return $dirs;
});

add_filter("get_the_guid", static function ($guid) {
    return is_string($guid) ? pfn_rewrite_preview_url($guid) : $guid;
});

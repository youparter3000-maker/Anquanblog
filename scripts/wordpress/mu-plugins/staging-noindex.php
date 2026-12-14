<?php
/**
 * Loopback staging configuration. This is site code, not an installed plugin.
 * It keeps noindex on. Nothing in this file removes noindex.
 */

add_filter("wp_robots", function ($robots) {
    $robots["noindex"] = true;
    $robots["nofollow"] = true;
    unset($robots["index"], $robots["follow"]);
    return $robots;
});

add_filter("robots_txt", function () {
    return implode("\n", [
        "User-agent: *",
        "Allow: /",
        "",
        "# Staging noindex is the HTML robots meta. This file is not access control.",
        "Sitemap: " . home_url("/wp-sitemap.xml"),
        "",
    ]);
}, 99);

add_filter("style_loader_src", function ($src) {
    if (is_string($src) && preg_match("#fonts\\.(googleapis|gstatic)\\.com|google-analytics|googletagmanager|doubleclick|googlesyndication#i", $src)) {
        return false;
    }
    return $src;
});

add_filter("script_loader_src", function ($src) {
    if (is_string($src) && preg_match("#google-analytics|googletagmanager|doubleclick|googlesyndication|fonts\\.(googleapis|gstatic)\\.com#i", $src)) {
        return false;
    }
    return $src;
});

add_action("wp_head", function () {
    echo "<style>
      html, body { overflow-x: visible; }
      body { overflow-wrap: anywhere; }
      .wp-site-blocks, main, .wp-block-post-content, .entry-content { max-width: 100%; min-width: 0; }
      pre, .wp-block-code, .wp-block-preformatted, .table-scroll { max-width: 100%; min-width: 0; overflow-x: auto; }
      .table-scroll th, .table-scroll td { overflow-wrap: normal; white-space: nowrap; }
      img, svg, video { max-width: 100%; height: auto; }
    </style>";
}, 99);

add_action("wp_body_open", function () {
    echo '<p class="provisional-banner">Provisional staging copy. This loopback address is not the production domain.</p>';
});

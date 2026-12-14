#!/bin/bash
set -u
cd /workspace
OUT=/workspace/artifacts/wordpress/runs/public-media-4xx
mkdir -p "$OUT"
php -l scripts/wordpress/public-media-4xx.php
php -l scripts/wordpress/mu-plugins/public-media-contract.php
php scripts/wordpress/public-media-4xx.php > "$OUT/stdout.txt"
php_exit=$?
printf 'PHP_EXIT:%s\n' "$php_exit" >> "$OUT/stdout.txt"
PHP_EXIT="$php_exit" php -r 'file_put_contents("/workspace/artifacts/wordpress/runs/public-media-4xx/os-exit.json", json_encode(["phpExit"=>(int)getenv("PHP_EXIT"),"overallExit"=>(int)getenv("PHP_EXIT"),"clock"=>gmdate(DATE_ATOM)], JSON_PRETTY_PRINT)."\n");'
exit "$php_exit"

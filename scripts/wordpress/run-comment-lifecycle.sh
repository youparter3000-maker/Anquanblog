#!/bin/bash
set -u
cd /workspace
OUT=/workspace/artifacts/wordpress/runs/comment-text-only
mkdir -p "$OUT"
php -l scripts/wordpress/comment-lifecycle.php
php -l scripts/wordpress/mu-plugins/comment-text-only.php
php scripts/wordpress/comment-lifecycle.php > "$OUT/http-stdout.txt"
php_exit=$?
printf 'PHP_EXIT:%s\n' "$php_exit" >> "$OUT/http-stdout.txt"
sleep 16
export WP_BROWSER_RUN_ID=comment-text-only
node scripts/wordpress/comment-browser.mjs > "$OUT/browser-stdout.txt"
browser_exit=$?
printf 'BROWSER_EXIT:%s\n' "$browser_exit" >> "$OUT/browser-stdout.txt"
overall=1
if [[ "$php_exit" -eq 0 && "$browser_exit" -eq 0 ]]; then
  overall=0
fi
PHP_EXIT="$php_exit" BROWSER_EXIT="$browser_exit" OVERALL="$overall" php -r 'file_put_contents("/workspace/artifacts/wordpress/runs/comment-text-only/os-exit.json", json_encode(["phpExit"=>(int)getenv("PHP_EXIT"),"browserExit"=>(int)getenv("BROWSER_EXIT"),"overallExit"=>(int)getenv("OVERALL"),"clock"=>gmdate(DATE_ATOM)], JSON_PRETTY_PRINT)."\n");'
printf 'OVERALL_EXIT:%s\n' "$overall" >> "$OUT/http-stdout.txt"
exit "$overall"

#!/bin/bash
set -u
cd /workspace
OUT=/workspace/artifacts/wordpress/runs/public-media-experiment
mkdir -p "$OUT"

if ! ss -ltn | awk '/127.0.0.1:3306/ {found=1} END {exit found?0:1}'; then
  tmux -f /exec-daemon/tmux.portal.conf has-session -t "=wp-loopback" 2>/dev/null || tmux -f /exec-daemon/tmux.portal.conf new-session -d -s wp-loopback -c /workspace -- bash -l
  tmux -f /exec-daemon/tmux.portal.conf send-keys -t wp-loopback:0.0 'sudo -u mysql mariadbd --datadir=/var/lib/mysql --bind-address=127.0.0.1 --port=3306 --socket=/run/mysqld/mysqld.sock --pid-file=/run/mysqld/mysqld.pid --skip-networking=0' C-m
  sleep 1
fi
if ! ss -ltn | awk '/127.0.0.1:8743/ {found=1} END {exit found?0:1}'; then
  tmux -f /exec-daemon/tmux.portal.conf has-session -t "=wp-php" 2>/dev/null || tmux -f /exec-daemon/tmux.portal.conf new-session -d -s wp-php -c /workspace/wordpress-runtime -- bash -l
  tmux -f /exec-daemon/tmux.portal.conf send-keys -t wp-php:0.0 'php -S 127.0.0.1:8743 router.php' C-m
  sleep 0.5
fi

php -l scripts/wordpress/public-media-experiment.php
php -l scripts/wordpress/rollback-public-media.php
php -l scripts/wordpress/mu-plugins/public-media-contract.php

php scripts/wordpress/public-media-experiment.php > "$OUT/stdout.txt"
php_exit=$?
printf 'PHP_EXIT:%s\n' "$php_exit" >> "$OUT/stdout.txt"

export WP_BROWSER_RUN_ID=browser-public-media-experiment
node scripts/wordpress/browser-lifecycle.mjs > "$OUT/browser-stdout.txt"
browser_node_exit=$?
browser_derived=1
if [[ "$browser_node_exit" -eq 0 ]]; then
  browser_derived=$(php -r '$j=json_decode(file_get_contents("/workspace/artifacts/wordpress/runs/browser-public-media-experiment/browser-lifecycle.json"), true); $bad=false; foreach (($j["steps"]??[]) as $s) { if (($s["status"]??"")!=="PASS") $bad=true; } if (!$j || ($j["steps"]??[])===[]) $bad=true; echo $bad?"1":"0";')
fi
printf 'BROWSER_NODE_EXIT:%s\nBROWSER_DERIVED_EXIT:%s\n' "$browser_node_exit" "$browser_derived" >> "$OUT/stdout.txt"

overall=1
if [[ "$php_exit" -eq 0 && "$browser_derived" -eq 0 ]]; then
  overall=0
fi
export PHP_EXIT="$php_exit" BROWSER_NODE_EXIT="$browser_node_exit" BROWSER_DERIVED="$browser_derived" OVERALL="$overall"
php -r '$doc=["phpExit"=>(int)getenv("PHP_EXIT"),"browserNodeExit"=>(int)getenv("BROWSER_NODE_EXIT"),"browserDerivedExit"=>(int)getenv("BROWSER_DERIVED"),"overallExit"=>(int)getenv("OVERALL"),"clock"=>gmdate(DATE_ATOM)]; file_put_contents("/workspace/artifacts/wordpress/runs/public-media-experiment/os-exit.json", json_encode($doc, JSON_PRETTY_PRINT)."\n");'
printf 'OVERALL_EXIT:%s\n' "$overall" >> "$OUT/stdout.txt"
exit "$overall"

# Resume checkpoint, 2026-11-10

Work resumed from `f55a0cad19c3ef58aecdb58e49a76e6e7faf2c72`. The tree was clean except an untracked `.vscode/` directory, which is not part of this checkpoint. The WordPress verdict file, the restore roundtrip report, and the browser lifecycle file were not rewritten. Their SHA-256 values still match that verdict.

The isolated fixture was started again on loopback only: PHP `127.0.0.1:8743` and MariaDB `127.0.0.1:3306`. No plugin was installed. No file gateway was added.

## Draft media

Two candidates were read from their WordPress.org plugin pages and were not installed.

Prevent Direct Access Lite protects a file only after it is marked protected. Its free rule is the file author and an admin. Editor-versus-another-contributor rules are described as Gold. It tells the operator to install Apache, Nginx, or IIS rewrites. This fixture uses PHP's built-in server. The PHP manual says a router that returns false serves the file as-is, and that server does not apply `.htaccess`.

AAM Protected Media Files is an add-on to Advanced Access Manager. Its page requires a manual web-server redirect for `wp-content/uploads`, and it says a default rule for every file is a premium add-on. That is a second plugin plus a server this runtime does not have.

The live read of the preserved file `/wp-content/uploads/2026/11/probe-1.png` returned HTTP 200, `image/png`, 70 bytes, and the same SHA-256 as the file on disk. Anonymous media REST returned HTTP 200 and included that path. No derived image sizes are on disk. The restored database lists both uploads as unattached (`post_parent` 0). Draft and pending posts do not own them. This confirms the static file is still world-readable. It does not replace the earlier unpublished-parent result in `artifacts/wordpress/media-isolation.json`.

The editor, owner, and other-contributor matrix was not run. Without a supported control, those requests would only read the same open file.

## Authenticated preview

The Apps path is stopped. The official page is `https://cursor.com/docs/cloud-agent/apps`. A private or team app is behind Cursor sign-in, and nothing is published until the owner publishes it. When an app needs a database, the documented database is Postgres. The page does not describe hosting this PHP process, this MariaDB datadir, or the uploads directory. This run has no linked environment and no Apps publish tool. The dashboard login is the documented sign-in for an app that already exists. It does not show that this fixture can be hosted. No app was created, and no hosting terms were accepted.

Owner action, only if this path should continue: sign in to the Apps dashboard and confirm that a private or team app, not a public URL, can run this existing PHP 8.3 server and MariaDB 10.11 datadir with its uploads, without replacing MariaDB with Apps Postgres, and then explicitly approve that publish, including any terms the dashboard presents.

## Still unproved

Remote protected preview. A supported way to deny anonymous bytes, thumbnails, attachment metadata, lists, and feeds while an editor or the owner can still read them. Behavior when a published attachment becomes unpublished. Physical devices.

The current WordPress verdict remains **NOT_ACCEPTED**.

## Next checkpoint

The next useful checkpoint is one of these, after an explicit approval: the owner confirmation above, or a web server that can apply a documented WordPress-role rule to the real upload URL. Neither rejected plugin's free tier is that rule on this PHP server. Until one of those exists, the privacy and remote gates stay unmet.

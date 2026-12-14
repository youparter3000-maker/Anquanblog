# WordPress feasibility slice

Isolated on this VM. Bound to `127.0.0.1:8743`. Not a public site. No DNS, VPS, Search Console, tunnel, or new account.

## Versions

- PHP 8.3.6 (Ubuntu package `php8.3`, built 19 Oct 2026)
- MariaDB 10.11.14, package `1:10.11.14-0ubuntu0.24.04.1`, listening on `127.0.0.1:3306`
- WordPress 7.1.4 from `https://wordpress.org/latest.tar.gz`
- Tarball SHA-256 `881e53a4681ff2cd911651b11cccdede5ae477ddf0765af5d6a1a8b219a1d835`
- WP-CLI 2.12.0
- No third-party plugin was installed
- Core auto-updates are off

Runtime files, the database, and fixture passwords stay outside git. Passwords are mode `0600` under the workspace user home directory.

Maintenance for a later slice is apt updates for PHP and MariaDB, and replacing the WordPress tarball for core. That is not scheduled here.

## Roles

Default WordPress capabilities, not a custom role:

- Contributor can edit and submit their own posts. Contributor does not have `publish_posts`.
- Author does have `publish_posts` for their own posts. This slice does not use Author and does not claim Author cannot publish.
- Editor has `publish_posts` and `edit_others_posts`.

HTTP results are in `artifacts/wordpress/workflow.json`. Contributor publish returned 403 and the post stayed `draft`. Anonymous draft URL returned 404. Anonymous single-post REST returned 401. Anonymous `status=draft` returned 400 with `rest_forbidden_status`. The contributor preview returned 200. Submit for review returned pending. The editor read and preview returned 200, then publish returned 200. The public page is `noindex, nofollow`.

## Media, preserved failure

Editor upload returned 201. While the parent post was still unpublished, anonymous REST returned 200 and the direct file URL returned 200. That check stays FAIL in `artifacts/wordpress/workflow.json`.

A later read of the same file, saved separately in `artifacts/wordpress/media-isolation.json`, returned 200 for an anonymous request, for the contributor who can preview their own draft, and for a request that carried only the Astro preview bearer token. The token status matched the anonymous status. The preview token is not a WordPress identity, and holding it does not isolate unpublished media. A contributor preview session also does not stop a direct read of another upload.

WordPress core serves `wp-content/uploads` as static files. An unguessable filename is not access control. Gating every private file would need a custom file gateway. That was not added, and no new identity service was created. This is a blocker for “all private preview paths,” not a passed check.

## Viewport, preserved failure

Before containment, emulated widths 320, 390, and 768 overflowed the document by 401, 341, and 53 pixels on `/nextjs-app-router-cookies-prerender-2/`. That failure is kept in `artifacts/wordpress/viewport-overflow-failure.json`. The PNG files were later overwritten, so they are not the failure evidence.

A later measurement, after CSS that scrolls `pre` and tables inside themselves, is in `artifacts/wordpress/viewport-after-containment.json`. Document overflow was 0 at 320, 390, 768, and 1280, and `body` overflow-x was `visible`. `overflow: hidden` was not used on `body`. The later measurement does not erase the earlier failure. Physical devices remain untested.

## Browser lifecycle

API results are not browser proof. Earlier screenshots under `artifacts/wordpress/screenshots/` stay as history.

Run `browser-20261109T1710` read the new tab while it was still `about:blank` and the text was only “Generating preview…”. That FAIL is kept in `artifacts/wordpress/runs/browser-20261109T1710/`. The saved post content already contained `Browser lifecycle sentence. Fixture contributor draft.` The expected sentence was not changed.

Run `browser-20261109T1740` waited until the preview tab left `about:blank`. The document was `/?p=33&preview=true` and contained that sentence. Contributor and editor were separate logins. The contributor wrote, previewed, and submitted. The editor opened the pending post and published from the editor control. That run is browser evidence, not a relabel of the REST checks.

## Remote preview candidates

No remote private preview was turned on. Cursor Apps Private/Team login hosting and WordPress VIP access-controlled files were not activated or available as core self-hosted behavior. A non-VIP file adapter that reuses a WordPress session was not built. Those are untested candidates, not a claim that a private preview is impossible on every platform. Remote protected preview remains NOT DELIVERED. Draft-media direct access remains FAIL.

## Backup

`artifacts/wordpress/restore-sql-media-config.json` records a restore of the SQL dump, the uploads archive, `wp-config.php`, and the staging configuration file. `wp_restore_post_revision` was not called. Checksums are in that file. The database dump and `wp-config.php` stay outside git because they contain credential material.

## Backup and revisions

Release A is a `mysqldump` plus an uploads archive, stored outside git. The repo records SHA-256 values in `artifacts/wordpress/workflow.json`. A later content edit and an extra upload were not promoted to the current release pointer. Restoring the SQL dump and the uploads archive brought the post content hash back to release A and removed the extra file. Revision count went from 2 to 1.

A post revision is a `revision` row for one post. Restoring a revision rewrites that post's fields. It does not replace other tables, options, users, or files on disk. The restore demonstrated here replaced the database and the uploads archive. It is not the same operation as restoring a revision.

## Not delivered

Remotely accessible protected preview: NOT DELIVERED. This run's environment has no access-controlled preview publisher. The loopback server remains. No tunnel was opened.

Production canonical, DNS, and Search Console: PRODUCTION NOT IMPLEMENTED. Noindex stays on.

Physical devices: PHYSICAL_UNTESTED. Screenshots are Chromium viewport emulation.

Independent specialist review: PENDING.

## Later resume

The 2026-11-10 resume did not change the results above. The candidate check and the live file read are in `docs/resume-media-preview.md` and `artifacts/wordpress/runs/resume-media-preview/report.json`.

# Scope proposal: public figures only

Status: **PROPOSED**. This is a decision document for the CEO and owner. It does not change the fixture, the roles, the uploads, or the acceptance result.

The blog's job is English technical publishing: text drafts, editorial review, browser preview, and a public article. Private attachments and cross-author file sharing were a team-added design. This proposal drops that design.

M1 stays **NOT_ACCEPTED**. `artifacts/wordpress/media-isolation.json` stays the historical media **FAIL**. Remote owner-openable preview stays a separate mandatory gap. A simpler media contract does not fill it.

## Recommendation

Adopt this publishing contract, and enforce it before a file is written:

- Drafts, pending review, private posts, and password-protected posts have text only.
- A figure, PDF, or other Media Library file may be added only to a post that is already `publish` and has an empty password. That add is an explicit later edit of the live article.
- The file, every generated size, and the attachment metadata are public at that moment.
- Historical test files `probe.png` and `probe-1.png` are quarantined by moving them out of the document root into the existing private store. That happens only after this proposal is accepted. Their old anonymous HTTP 200 remains on record.

The enforcement is one site policy on three core write hooks. It is not a request-time file gateway, and it is not a per-file toggle.

## What the editorial workflow gives up

- No figure in a draft, in review, or in preview. The preview remains a text preview.
- No standalone Media Library upload and no unattached file.
- No image that only the author, a reviewer, or another contributor can see.
- A published article that later returns to draft does not take its files with it. The URLs stay public.
- Deleting a figure removes the file and its sizes from this server. It does not make a copy already fetched, or a future cache, confidential.
- An image URL that is already public stays public when a draft embeds it.
- Pasted `data:image` content is rejected on save, so a screenshot cannot sit inside the draft HTML and then become public by accident. The current database has no `data:image` content.

Text drafts, autosave, revisions of that text, contributor submission, editor review, browser preview, and publish stay.

## Where a write can be refused

WordPress 7.1.4 in this fixture has no setting for this contract. Core still allows an Editor, Author, or Administrator with `upload_files` to store a file for a draft. The Contributor role does not have `upload_files`; that default stays.

These are the writes that land in `wp-content/uploads`:

| Route | Core function | Hook that runs before the public file is created |
| --- | --- | --- |
| Block editor, REST multipart, Media → Add New, `async-upload.php`, `admin-ajax.php` `upload-attachment` | `wp_handle_upload()` via `media_handle_upload()` | `wp_handle_upload_prefilter` |
| REST raw body | `wp_handle_sideload()` | `wp_handle_sideload_prefilter` |
| XML-RPC `wp.uploadFile` and `metaWeblog.newMediaObject` | `wp_upload_bits()` | `wp_upload_bits` |

XML-RPC writes the file and only then checks `edit_post` on the parent. A policy that starts after that check is already too late. Hiding the editor button, or blocking only `/wp/v2/media`, leaves the other two routes open.

The same three hooks also cover WP-CLI `media import` and `media_sideload_image`, because those call the same functions. A shell copy into `uploads/` does not. That is an operator path on this VM, not an editorial request.

Autosave and revisions copy post text. They do not create attachment files. A `data:image` payload is text. `rest_pre_insert_post` can reject it for the block editor. The classic editor save needs the same check on `wp_insert_post_data`, with the save aborted rather than silently stripped.

Apache or Nginx on this same VM, loopback only, is ordinary hosting and is available if a later experiment wants it. It is not the missing control. The PHP built-in server returned HTTP 200 for a file placed in a disposable document root. A normal web server serves a file in its document root the same way. A rewrite that checks identity before serving would be the forbidden custom file gateway.

## Explicit public-file semantics

| Situation | Meaning under this contract |
| --- | --- |
| File added to a live, non-password article | Public, including every intermediate size and REST metadata. Anonymous HTTP 200 is success. |
| Draft embeds an older public URL | The URL stays public. The draft does not make it secret. |
| Post returns to draft, pending, or private | Post HTML follows the post status. Existing file URLs stay public. |
| Editor deletes the attachment | This server deletes the original and generated sizes. Prior downloads and any later CDN are outside that delete. |
| Password-protected post | No upload. A file URL would not inherit the password. |
| Historical `probe.png` and `probe-1.png` | Test residue, currently unattached and still fetchable. Quarantine removes them from the document root. It does not rewrite the recorded HTTP 200. |

## Acceptance matrix

Nothing in this table is a new pass. "Proposed" means the check to run after an explicit decision.

| Check | Now | After an accepted contract |
| --- | --- | --- |
| Anonymous read of `probe-1.png` | **FAIL**, preserved | Quarantine, then 404 on that URL. Old evidence stays **FAIL**. |
| Editor or admin upload to a draft, pending, private, password, or unattached item | Allowed for roles with `upload_files` | Rejected. No new file and no new attachment row, on REST multipart, REST raw, admin-ajax, and XML-RPC. |
| Contributor upload | No `upload_files` | Unchanged. |
| Upload to a published, non-password article | Public file | Still public. Anonymous 200 of the original and each size is expected. |
| Unpublish after that upload | File would stay public | File stays public. Recorded as the contract, not a failure. |
| Delete attachment | Not the current experiment | File and sizes gone from this server. Not called confidentiality. |
| `data:image` in a save | None stored | Save rejected. Text draft still saves. |
| Draft text, review, browser preview, publish | Shown in `browser-20261109T1740` | Same path, without a file upload. |
| Remote owner-openable preview of the whole site | **NOT_DELIVERED** | Still required. This contract does not supply it. |
| UI or REST hidden while the other write routes work | Insufficient | Not accepted as enforcement. |

## Remote preview

No concrete supported path in this run hosts this loopback site for the owner.

The native tool catalog has no preview-publish command. This run has no linked environment. The Apps documentation describes a Cursor-hosted app, Cursor sign-in after the owner publishes, and Postgres when that app needs a database. It does not describe attaching this PHP process or this MariaDB datadir. This proposal does not ask anyone to log in to discover whether that works, and it does not publish an app or accept hosting terms.

The missing dependency is a platform feature that can present this existing loopback process to the authenticated owner without a public port. Loopback and `noindex` stay as they are.

## Quality caveats carried forward

These describe the existing evidence. This proposal does not rewrite it.

- The restore roundtrip mutated the database description and the uploads tree, then restored those hashes. It copied `wp-config.php` and the staging file back, but it never changed their contents first. Config equality is not a third mutation experiment.
- The raw SQL and the upload trees are outside git. A reviewer without this VM cannot recompute those hashes.
- `scripts/wordpress/current-verdict.mjs` always records remote preview as **NOT_DELIVERED** and always exits 2. It checks specific historical files. It is not a general gate. Its saved `gitHeadAtRun` is `38503a8347f8f30d21eacfcb1c9c46b9e84fc99e`, the parent of the commit that added the script.
- At this review, `HEAD` is `34a75f59a0fc80f4b126077b5f2430daf79a53db`. The only dirty path is untracked `.vscode/`. Script hashes are in `artifacts/wordpress/runs/scope-proposal-public-media/evidence.json`. A future rerun should store the script hashes, the dirty state, and the process exit code beside the new output. The historical verdict file stays put.

## What a real next experiment is

Run it only after the CEO or owner accepts this contract. Do it on the loopback fixture, or on a disposable copy if the experiment must avoid the retained posts until the probes are green.

1. Add the three pre-write hooks and the `data:image` save rejection. Do not add a download gateway.
2. Run the rejection matrix above as an editor, an administrator, and a contributor. Assert the uploads directory and attachment rows do not gain files.
3. Add one figure to the already published article and record anonymous 200 for the original and each size.
4. Move that article back to draft and record that the file URL is still 200.
5. Delete that figure and record that the original and sizes are gone from disk.
6. Repeat the text browser path: contributor draft, preview, submit, editor publish.
7. Quarantine the two historical probe files out of the document root. Leave `media-isolation.json` unchanged.
8. Leave remote preview **NOT_DELIVERED** unless a concrete platform path exists by then.

Until that decision, the fixture keeps serving the historical test files, and the verdict stays **NOT_ACCEPTED**.

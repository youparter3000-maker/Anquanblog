# Preview access

The preview server listens on `127.0.0.1:8741` only. It is not a public tunnel and it is not a remotely accessible private URL. Opening that address from another machine is not expected to work.

A token is created at `~/.local/share/provisional-field-notes/preview.token` with mode 0600 if it is missing. The server never prints the token. Requests without `Authorization: Bearer` or the `preview_session` cookie receive HTTP 401 and a short unauthorized page that does not include the publication. Unknown URLs, after authorization, receive HTTP 404 and the built 404 page, not HTTP 200.

`X-Robots-Tag: noindex, nofollow` is sent on preview responses. That header is not the access check. `robots.txt` has no `Disallow` rule.

There is one site origin for every viewport. There is no mobile host and no separate application domain.

# Queued private-preview and reading fixes

These are not accepted and have not been measured on a physical device.

## Admin through the private tunnel

`/wp-admin/` was HTTP 200 with the public blog, because the PHP built-in router sent that directory to the front controller. `/wp-admin/index.php` was the real admin entry and redirected to loopback. Scripts, the theme font, and the WordPress mark were also generated on `127.0.0.1:8743`, which the owner's browser cannot open.

The owner's browser reached the login form with `redirect_to` on `http://localhost:8743`, while other links stayed on `http://127.0.0.1:8743`. That means the relay presents `Host: localhost:8743`, not the public tunnel name. A replay that sets the public name itself is not evidence. The preview origin is now applied only for that relay host, and only to the fixed address `https://vtml0t7p-8743.use.devtunnels.ms`. The database values stay `http://127.0.0.1:8743`. Rollback is removing `tunnel-host-urls.php`. The owner's authorized browser has not rechecked this change.

## Reading table

The phase C source table keeps `/reads-cookies` in the route column and `◐` in the symbol column. A CEO screenshot showed those cells visually tight, with the symbol only partly visible. That screenshot does not prove the stored symbol was cropped in the source, and the symbol was not changed. The queued fix is local horizontal scrolling and a visible row separator so the longest route and the symbol can both be read. It still needs checks at 390px, 200 percent zoom, and keyboard scrolling. One partial screenshot is not a mobile or whole-site pass.

## Comment checkpoint

Text-only comments and holding new comments are in progress. The browser review was interrupted. Two HTTP submissions returned 409 from the native flood window, so those two cases are not a completed pass. Image comments stay out of scope.

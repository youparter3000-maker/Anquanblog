---
title: "What next build prints when a page calls cookies()"
description: "On Next.js 16.4.5 with the create-next-app Cache Components default, cookies() outside Suspense fails the production build. The same read inside Suspense is marked a partial prerender. Curl output is recorded separately from the route table."
slug: nextjs-app-router-cookies-prerender
category: app-router
authorId: editorial-record
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-11-09T16:05:30.000Z"
updatedAt: "2026-11-09T16:05:30.000Z"
sources:
  - title: "Building your application"
    url: "https://nextjs.org/docs/app/guides/building"
    accessed: "2026-11-09"
  - title: "cookies"
    url: "https://nextjs.org/docs/app/api-reference/functions/cookies"
    accessed: "2026-11-09"
corrections: []
experiment:
  status: complete
  fixture: experiments/app-router-rendering
  runId: 20261109T160600Z
  node: v22.23.4
  next: 16.4.5
  react: 19.3.0
  logSha256: da86c56c588a3a2f7daed67324d53b83ad8c792f4af0ca3db79344bbedfd16d4
---

This run did not use a production host. The question is only what one local `next build` and the following `next start` did with two App Router pages.

## Method

The fixture started from `create-next-app@16.4.5`. Its `next.config.ts` keeps `cacheComponents: true` and `partialPrefetching: true`. `turbopack.root` points at the fixture directory so the parent publication lockfile is not chosen as the workspace root. The layout does not import `next/font/google`.

Two routes were added. `/prerendered` returns static text and does not call `cookies()`, `headers()`, or `fetch`. `/reads-cookies` reads a `theme` cookie. Phase B calls `cookies()` in the page with no `Suspense` boundary. Phase C moves that read inside `Suspense`, with fallback text `theme=loading`.

The stored run id is `20261109T160600Z`. Commands, from `experiments/app-router-rendering`:

```text
npm ci
RESULT_RUN_ID=20261109T160600Z node run-experiment.mjs
```

Node was v22.23.4. Installed packages were Next.js 16.4.5 and React 19.3.0. The success log SHA-256 is `da86c56c588a3a2f7daed67324d53b83ad8c792f4af0ca3db79344bbedfd16d4`. The failed phase B log SHA-256 is `0e3386f502c9129525441501e4053d3a564ac84872fd85ef5e0879ae45d6c3fe`.

## What the build printed

Phase B compiled, then prerender failed. The log says the route `/reads-cookies` hit uncached or runtime data during prerendering, and it names `cookies()` outside `<Suspense>`. The build worker exited with code 1. That exit is the observation. It is not a claim about every Next.js project, because this config has Cache Components on.

Phase C, with the cookie read inside `Suspense`, exited 0. The route table was:

| Route | Symbol in the phase C table | Meaning printed under the table |
| --- | --- | --- |
| `/` | ○ | prerendered as static content |
| `/_not-found` | ○ | prerendered as static content |
| `/prerendered` | ○ | prerendered as static content |
| `/reads-cookies` | ◐ | prerendered as static HTML with dynamic server-streamed content |

![Route symbols printed by the phase C next build. This is the build table, not a performance chart.](/figures/app-router-route-table.svg)

The file `.next/server/app/prerendered.html` was 6177 bytes and contained `PRERENDERED_MARKER`. The file `.next/server/app/reads-cookies.html` was 1235 bytes. It contained `COOKIE_SHELL_MARKER` and `theme=loading`. It did not contain `theme=lab`.

## What curl returned

`next start` listened on `127.0.0.1:3211`. These are document responses, not a browser session.

`GET /prerendered` returned `HTTP/1.1 200 OK`, `x-nextjs-cache: HIT`, `x-nextjs-prerender: 1` on two header lines, and `Cache-Control: s-maxage=31536000`. The body was 6177 bytes and contained `PRERENDERED_MARKER`.

`GET /reads-cookies` with no cookie, with `theme=lab`, and with `theme=other` each returned `HTTP/1.1 200 OK`, `x-nextjs-prerender: 1`, `x-nextjs-postponed: 1`, and `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`. Each body contained the fallback text `theme=loading`. None contained the contiguous string `theme=lab`. The `theme=lab` response did contain the flight fragment `["theme=","lab"]`. The other two responses did not contain the substring `lab`.

The phase B log also printed this address, which this run did not fetch: [https://nextjs.org/docs/messages/blocking-prerender-dynamic](https://nextjs.org/docs/messages/blocking-prerender-dynamic).

A long line from the fixture runner, kept here so the code block can scroll on its own:

```text
const observed = "phase-c /reads-cookies is partial prerender; x-nextjs-postponed is 1; the shell file contains theme=loading; the lab document contains the split flight record theme= and lab rather than the contiguous string theme=lab";
```

## Findings

With this default Cache Components config, a page that awaits `cookies()` outside `Suspense` does not finish `next build`. Putting that read inside `Suspense` lets the build finish, and the table marks `/reads-cookies` as ◐ while `/prerendered` stays ○. The shell HTML saved at build time includes the fallback, not the cookie value. A later document curl still shows `theme=loading` in the HTML and, only when the request cookie is `theme=lab`, puts `lab` in the postponed flight payload as a separate string.

## Limitations

This is one Node process on this VM. It is not a production deployment, not a CDN, and not a benchmark. Cache Components stayed at the scaffold default. A project that turns Cache Components off was not measured. The layout did not load Google fonts. Curl did not execute the client script that the postponed response includes, so this article does not say a browser painted the cookie value. The official building guide and cookies reference were used to choose the fixture. The route symbols and headers above are copied from the stored logs, not filled in from the docs. See the [App Router](/category/app-router/) category for the list that includes this article.

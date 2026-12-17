# Comments (Giscus)

Article comments are powered by [giscus](https://giscus.app/). Comment data lives in this repository's
**GitHub Discussions** — there is no database, no extra hosting, and no third-party comment platform.
A GitHub account is required to post.

## Current state

**Enabled.** `src/config/comments.mjs` holds the `General` category ID, and every published article
renders the giscus widget at the bottom.

If `categoryId` is ever cleared, the component degrades silently: no comments section is rendered and
no giscus script is loaded. This makes it safe to disable comments without touching templates.

## How the GitHub side was set up

**1. Enable Discussions**

Open <https://github.com/youparter3000-maker/Anquanblog/settings> and, under **Features**, tick
**Discussions**. (It is currently off — confirmed via the GitHub API.)

**2. Create the comment category**

Open the **Discussions** tab, create a category named `General`, and choose the **General** discussion
format. Allow comments. This is the category the site expects; if you prefer another name, change
`category` in `src/config/comments.mjs` to match.

**3. Get the category ID**

Open <https://giscus.app/>, enter `youparter3000-maker/Anquanblog` as the repository, and the page will
generate a script tag. Copy the value of `data-category-id` — it looks like
`DIC_kwDOWTGpog4CUxxxx`. If the page asks to install the giscus app, approve it for this repository.

**4. Paste it in**

Edit `src/config/comments.mjs`:

```js
const categoryId = "DIC_kwDOWTGpos4DNtVO"; // General category, from giscus.app
```

Commit and push. Cloudflare Pages rebuilds automatically and comments appear at the bottom of every
published article.

## Verify

Visit any published article and confirm the **Comments** heading is present, the giscus widget loads,
and a test comment appears in the repository's Discussions. If the widget shows an error, the usual cause
is a mismatched `category` / `categoryId` pair — re-check both values on giscus.app.

## Design notes

- `data-mapping="pathname"` ties each discussion thread to an article URL, so renaming a slug starts a
  new thread. Keep slugs stable after publishing.
- `data-loading="lazy"` defers the widget until it scrolls into view, keeping page load fast.
- The widget is not gated by the advertising consent controls: it is not an ad or analytics script. Its
  data handling is disclosed in `/privacy/`.
- `repoId` (`R_kgDOWTGpog`) is the repository's GraphQL node ID and stays stable; only `categoryId`
  needs to be filled in manually.

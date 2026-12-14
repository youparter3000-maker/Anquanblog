---
name: publish-blog-article
description: This skill should be used when publishing or updating an article in the D:/web/blog Astro blog, especially when the source material is a Feishu (飞书) cloud document or wiki node. It covers reading the Feishu doc and its attachments through the lark-cli connector, translating Chinese notes into English technical prose, generating schema-valid frontmatter, running intake and build, and committing to the repository. Trigger on phrases like "发布文章", "把这篇飞书文档发到博客", "translate and publish", "publish this note to the blog", or when the user pastes a feishu.cn wiki/doc URL alongside an intent to publish.
agent_created: true
---

# Publishing an Article to the Blog

The blog at `D:/web/blog` is a static Astro site. Articles are Markdown files
in `src/content/articles/`. There is no CMS. Publishing means writing a
schema-valid file, validating it, building, and pushing to GitHub, where
Cloudflare Pages rebuilds.

The repository is `github.com/youparter3000-maker/Anquanblog`, branch `main`.
The local working copy is already a clone with `origin` configured.

## When to use

Use this skill when the user wants an article added to the blog, whether the
source is a Feishu document, a URL, pasted text, or an existing draft. Also use
it when updating a published article's body or metadata.

## Workflow

### Step 1: Acquire the source material

If the source is a Feishu wiki or doc URL, the feishu connector must be
connected. Read the document:

```bash
lark-cli docs +fetch --doc "<url>" --doc-format markdown --as user
```

The response is JSON. The body is under `data.document.content`. Attachments
appear as `<figure><source name="..." mime="..." size="..." token="..."/></figure>`.
Extract the `token` and download:

```bash
lark-cli docs +media-download --token "<file_token>" --output "/tmp/<name>" --as user
```

**Critical:** attachments cannot be fetched any other way. Plain HTTP fetching
of a Feishu page returns a JavaScript shell with an empty `<title>`, and the
export APIs return `{"code":5,"msg":"Login Required"}`. Document *body* text is
readable through public page rendering, but attachments are stored in the
drive layer behind a separate auth check. If the connector is not connected,
say so and ask the user to connect it rather than silently skipping the
attachment -- the attachment is often where the useful material is.

### Step 2: Decide the article count

Do not ask the user whether to split. Decide, state the decision and the
reason in one sentence, and proceed. The user asked for this judgement to be
made for them.

Score the source against four tests. **Split when two or more tests pass;
keep as one article otherwise.**

| Test | Passes when |
| --- | --- |
| **Two audiences** | A reader would need one half but not the other. Setup instructions for someone who already has an environment; language semantics for someone who does not. |
| **Two categories** | The halves map cleanly onto different entries in `categories.mjs`. A split that lands both halves in the same category is usually not worth the fragmentation. |
| **Standalone sections** | Each half has its own topic sentence, its own conclusion, and can be read without the other. |
| **Length imbalance** | One topic exceeds roughly 60% of the material. The smaller half becomes an appendix inside a longer article — bad for both. |

Do **not** split for these reasons:

- **Length alone.** A 4000-word piece on one topic is one article. Long is not
  a reason; two topics is.
- **A list of examples.** Worked examples of the same concept belong with it.
- **A section that is only a heading.** If the source has an empty section, the
  fix is to write it, not to split it out. An empty section promoted to its own
  article is an empty article.
- **A FAQ or exercise block at the end.** Attach it to the article it tests.

When the source is a note with exercises (a homework file, a Q&A list), the
exercises support the article they test. Do not split them into a separate
"exercises" post — attach the interesting ones as worked examples.

The reverse decision also applies: if the source is two unrelated notes
stapled together and neither half reaches 200 characters of real content,
the honest answer may be one article covering both briefly, or reporting that
there is not enough material yet.

#### Structural evidence for the tests

Run the analyser before deciding. It reads the source and reports section
sizes, empty sections, and which sections name the same concept:

```bash
node .workbuddy-ai/skills/publish-blog-article/scripts/analyze-source.mjs <source.md|source.txt>
```

It works on Markdown and on plain numbered notes, in Chinese or English, and
it does not need the content translated first. Its verdict maps onto the tests:

| Analyser says | What it means | What to do |
| --- | --- | --- |
| `FINISH FIRST` | Sections with almost no body | Write them. Splitting an empty section produces an empty article. |
| `SPLIT into N` | N clusters each ≥35% of the material, no shared heading vocabulary | Take the split unless the **Two audiences** test clearly says otherwise. |
| `KEEP AS ONE, BUT CHECK THE TAIL` | No cluster dominates, several small unrelated ones do | The note is a grab bag. The main cluster is the article; read the tail and decide whether any piece is a separate post. |
| `KEEP AS ONE` | One concept family, smaller sections are details of it | Keep as one. |
| `STRUCTURE IS INCONCLUSIVE` | Headings are sentences, not labels, so vocabulary grouping cannot work | Read the content and apply the four tests by hand. Do not split on length alone. |

The analyser is evidence, not authority. The four tests decide. When you
override the analyser, say why in the commit message.

Write the decision into the commit message, so the reasoning survives.

### Step 3: Translate and write

Write in English for a senior engineer. The rules that matter:

- Be precise and short. No filler, no "in this article we will explore".
- Keep every command, version number, config key, and code block verbatim.
  Do not translate identifiers or comments inside code.
- Preserve the source's structure but retitle sections in English.
- Do not open with "This article is translated from..." or any provenance
  note. Provenance belongs in `sources`.
- Add the context a knowledgeable reader needs and the source omitted. If the
  source says `long` is 32 bits without noting that this is Windows-specific,
  say so and explain the LLP64/LP64 split. That kind of correction is the
  value the translation adds; it is not scope creep.
- Flag anything in the source that is wrong or deprecated. An article that
  reproduces a removed function without comment is worse than no article.

See `references/writing-style.md` for the voice and worked examples.

### Step 4: Verify every arithmetic claim

Before writing the body, run any hex-to-decimal conversion through a program.
Hand-computing two's complement has a real error rate, and a published wrong
number is worse than a missing one.

```bash
node .workbuddy-ai/skills/publish-blog-article/scripts/verify-numbers.mjs <draft.md>
```

The script prints unsigned and signed readings at 8, 16, 32, and 64 bits for
every hex literal in the body. Compare each against the prose. This is a
judgement check, not an assertion -- the numbers are right, deciding what the
article claims is still the author's job.

### Step 5: Write the frontmatter

Required fields, all of them, or the build fails:

```yaml
---
title: "Short and specific, not a sentence"
description: "One sentence, 120-160 characters, for the SEO description."
slug: lowercase-kebab-case
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-14T15:20:00.000Z"
updatedAt: "2026-12-14T15:20:00.000Z"
sources:
  - title: "Original Feishu document title"
    url: "https://<tenant>.feishu.cn/wiki/<token>"
    accessed: "2026-12-14"
corrections: []
---
```

Rules the schema enforces, plus two it does not:

- `status: published` and `review: approved` must appear together. `approved`
  with `draft` fails, and `published` with `pending` fails.
- `category` must be a key in `src/config/categories.mjs`. Read that file
  before choosing. If nothing fits, add a category (see Step 7) rather than
  forcing the article into a wrong one.
- `authorId` must be a key in `src/config/authors.mjs`. Currently `owner` and
  `editorial-record`.
- `sources` needs at least one entry with a real `http(s)` URL and an
  `accessed` date in `YYYY-MM-DD`.
- Timestamps are ISO 8601 with milliseconds and `Z`.
- **Description length is 120-160 characters.** The schema only requires a
  non-empty string, so nothing catches a 60-character description until a
  search engine truncates it. Check it explicitly.
- **The slug should describe the content, not the source document title.**
  `bits-bytes-and-bases` reads better in a URL than a transliterated title.

Full schema detail is in `references/schema.md`.

### Step 6: Validate, then intake

Two checks, in this order:

```bash
node .workbuddy-ai/skills/publish-blog-article/scripts/check-draft.mjs <draft.md>
node scripts/intake-article.mjs --file <draft.md> --dry-run
```

`check-draft.mjs` covers what intake does not: description length, category
existence, placeholder text, hex literal shape. `intake --dry-run` confirms
the schema and reports the body length.

When both pass, run intake for real:

```bash
node scripts/intake-article.mjs --file <draft.md>
```

Intake writes to `src/content/articles/<slug>.md` and refuses to write
anything that fails validation. If it replaces an existing file it writes a
`.bak` beside it. If it reports "No change", the file is already identical --
that is success, not a failure.

The body floor is 200 characters. Below that, intake rejects the draft. A
short but dense note can legitimately fall under the old 500 threshold; 200
is the current setting.

### Step 7: Build, verify, commit

```bash
npm run build
npm run typecheck
```

Build must complete with no schema errors. Typecheck should report 0 errors.
The three zod deprecation hints in `src/content.config.ts` are pre-existing
and unrelated; leave them.

Verify the output before committing:

```bash
grep -o '<a href="/articles/[a-z0-9-]*/">[^<]*' dist/articles/index.html
ls dist/category/
```

Then commit and push. Write a message that explains *why*, not just what:

```bash
git add src/content/articles/<slug>.md
git commit -m "Publish <topic>

<body: what the article covers and any correction made to the source>"
git push origin main
```

Push is what triggers Cloudflare Pages. Confirm the deployment in the
Cloudflare dashboard if the user asks; it cannot be verified from the repo.

### Step 8: Adding a category

Categories live in `src/config/categories.mjs`. Navigation is generated from
`Object.values(categories).filter(c => !c.hidden)`, so adding an entry is
enough -- no layout change needed.

```js
"c-toolchain": {
  slug: "c-toolchain",
  name: "C Toolchain",
  description: "One sentence shown at the top of the category page.",
  hidden: false,
},
```

Declare `hidden` on **every** entry, including `false`. Without it the inferred
union type makes `category.hidden` a type error under `astro check`.

**Never delete a category that still has articles.** The schema validates the
`category` field of every article file, drafts included, so removing an entry
breaks the build with `InvalidContentEntryDataError` even if no published
article uses it. To retire a category, set `hidden: true` and unpublish its
articles.

### Step 9: Updating or unpublishing

To update a published article, edit the file and set `updatedAt` to the current
time. Leave `publishedAt` alone; changing it reorders the article in the list.

To unpublish, set `status: draft` **and** `review: pending` together. Changing
only one fails the schema. Do not delete the file -- that 404s the URL and
breaks inbound links. A hidden article drops out of the list, home page,
author pages, RSS, and the sitemap automatically.

## What not to do

- Do not modify `src/config/` beyond adding a category or author, and say why
  if you do.
- Do not publish anything with `status` other than `published`.
- Do not republish an existing article as a new one when the source is empty.
  Report "no new content today" instead.
- Do not delete or rewrite published articles the user did not ask about.
- Do not leave temp files behind. Write drafts to a temp directory and remove
  them after intake.
- Do not state that a deployment succeeded. Pushing is verifiable; the
  Cloudflare build is not.

## Reference files

- `references/schema.md` -- the full content schema and every validation rule,
  with the exact error messages each produces.
- `references/writing-style.md` -- the editorial voice, with examples of the
  kind of correction that turns a translation into an article.

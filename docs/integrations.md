# Add chimein to your site

**English** | [简体中文](zh-CN/integrations.md) | [繁體中文](zh-TW/integrations.md) | [日本語](ja/integrations.md)

All three ways take the same [appearance options](appearance.md).

## Astro

```bash
npm install @chimein-js/astro
```

```astro
---
import Comments from "@chimein-js/astro/Comments.astro";
---

<Comments api="https://comments.example.com" light="solarized-light" dark="dracula" />
```

## Hugo

Copy `chimein.html` and `chimein-export.html` from
[`integrations/hugo/layouts/partials/`](../integrations/hugo/layouts/partials) into your
site's `layouts/partials/` (Hugo 0.156+), then:

```toml
[params.chimein]
api = "https://comments.example.com"
light = "solarized-light" # optional, see Appearance
dark = "dracula"
```

```go-html-template
{{ partial "chimein.html" . }}
```

## Anything else

```html
<section data-chimein data-api="https://comments.example.com"></section>
<link rel="stylesheet" href="https://comments.example.com/chimein.css" />
<script defer src="https://comments.example.com/chimein.js"></script>
```

This renders everything in the browser. To get the comments into your static HTML, fetch
`/api/comments.html?page=/your/page/` (one page) or `/api/export?html=1` (the whole site) during your
build and inline the result. `@chimein-js/core` exports `fetchExport` and `renderPage` for JavaScript
based generators.

## How rendering works

1. **Build time**: the integration downloads all public comments in one request and writes the
   finished HTML into each page. Pages without comments still get the form.
2. **In the browser**: the widget fetches the current comments of the page. If anything changed since
   the build it re-renders the thread, otherwise it leaves the HTML alone.
3. **Your own comment**: with `premoderation` on (the default), a new comment is stored in
   localStorage and shown only to its author, with an "Awaiting moderation" badge. On later visits
   the widget asks the Worker for its status by id. Approved comments turn into regular ones,
   rejected ones are marked "Not approved". With `premoderation` off, a comment is public as soon
   as it is posted.

To keep the static HTML fresh without pushing commits, rebuild on a schedule. See
[`examples/github-actions/refresh-comments.yml`](../examples/github-actions/refresh-comments.yml).

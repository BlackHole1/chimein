<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.png">
    <img src="docs/assets/hero-light.png" alt="chimein: comments for your personal blog, hosted on your Cloudflare account" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/BlackHole1/chimein/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/BlackHole1/chimein/ci.yml?branch=main&label=ci" alt="CI"></a>
  <a href="https://github.com/BlackHole1/chimein/releases"><img src="https://img.shields.io/github/v/release/BlackHole1/chimein" alt="Release"></a>
  <a href="https://www.npmjs.com/package/@chimein-js/astro"><img src="https://img.shields.io/npm/v/%40chimein-js%2Fastro?label=%40chimein-js%2Fastro" alt="npm"></a>
  <a href="https://pkg.go.dev/github.com/BlackHole1/chimein/cli"><img src="https://pkg.go.dev/badge/github.com/BlackHole1/chimein/cli.svg" alt="Go Reference"></a>
  <img src="https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare Workers and D1">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/BlackHole1/chimein" alt="License"></a>
</p>

<p align="center">
  <a href="https://chimein.bugs.cc/"><b>Website</b></a> | <a href="https://chimein.bugs.cc/playground/"><b>Playground</b></a>
</p>

<p align="center">
  <b>English</b> | <a href="docs/readme/README.zh-CN.md">简体中文</a> | <a href="docs/readme/README.zh-TW.md">繁體中文</a> | <a href="docs/readme/README.ja.md">日本語</a>
</p>

A name, an email, a comment. chimein is a self-hosted comment system for personal blogs that runs
on one Cloudflare Worker and one D1 database. Inspired by
[Your personal blog should have comments](https://medv.io/blog/your-personal-blog-should-have-comments).

## Highlights

- **Yours**: no logins, no third-party embeds, no trackers. Free-tier friendly.
- **SEO-friendly**: comments are baked into your static HTML at build time.
- **Moderation is optional**: hold new comments until you approve them, in the browser or in the terminal, or publish them right away.
- **Replies and likes**: replies nest up to 3 levels, with no accounts needed.
- **Delete and private**: readers can delete their own comments, and send one to you alone if you allow it.
- **Persistent drafts**: your draft, name, and email survive a reload.
- **10 themes, 10 palettes**: from GitHub to Dracula, plus plain CSS variables to build your own.
- **Lightweight**: a 11 kB gzipped script with zero dependencies. Works with Astro, Hugo, or any HTML page.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/flow-dark.png">
  <img src="docs/assets/flow-light.png" alt="One comment in four places: the form, your terminal if you moderate, the HTML the build writes it into, and the page, where the widget loads newer comments" width="100%">
</picture>

## Themes

A theme sets the layout; a palette sets six colors. Any theme works with any palette.
[See them all](docs/appearance.md).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/themes-dark.png">
  <img src="docs/assets/themes-light.png" alt="The 10 themes: plaintext, marginalia, thread, stamp, bubble, card, timeline, compact, forum, quote" width="100%">
</picture>

## Quick start

**1. Deploy the Worker** (requires Node 22.18+ and [Vite+](https://viteplus.dev))

```bash
git clone https://github.com/BlackHole1/chimein && cd chimein
vp install
cd packages/worker
npx wrangler d1 create chimein          # copy the database_id into wrangler.jsonc
vp run migrate
npx wrangler secret put ADMIN_TOKEN     # any long random string
vp run deploy
```

**2. Add it to a page**

```html
<section data-chimein data-api="https://comments.example.com"></section>
<link rel="stylesheet" href="https://comments.example.com/chimein.css" />
<script defer src="https://comments.example.com/chimein.js"></script>
```

To bake comments into static HTML, use the [Astro component or Hugo partial](docs/integrations.md).

**3. Moderate comments, or switch moderation off**

Premoderation is on by default: a comment is public once you approve it. To skip moderation, set
`premoderation: false` in [the config](docs/deploy.md#configure) and comments appear right away. You
can still delete them.

Open `https://comments.example.com/admin/` and sign in with your `ADMIN_TOKEN`. The
[admin page](docs/deploy.md#admin-page) also shows simple reports. If you prefer the terminal, use
the CLI:

```bash
go install github.com/BlackHole1/chimein/cli/cmd/chimein@latest
chimein login --endpoint https://comments.example.com
chimein review
```

Prebuilt binaries are on the [releases page](https://github.com/BlackHole1/chimein/releases).

## Documentation

| Guide                                  | Covers                                             |
| -------------------------------------- | -------------------------------------------------- |
| [Deploy and configure](docs/deploy.md) | All options, the admin page, rate limiting         |
| [Integrations](docs/integrations.md)   | Astro, Hugo, plain HTML, scheduled rebuilds        |
| [Appearance](docs/appearance.md)       | Themes, palettes, light and dark modes, custom CSS |
| [CLI](cli/README.md)                   | All moderation commands                            |
| [HTTP API](docs/api.md)                | Endpoints behind the widget and CLI                |
| [Contributing](CONTRIBUTING.md)        | Local development and repository layout            |

## License

[MIT](LICENSE)

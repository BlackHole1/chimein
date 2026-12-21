<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.png">
    <img src="docs/assets/hero-light.png" alt="chimein: comments for your personal blog, on your own Cloudflare account" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/BlackHole1/chimein/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/BlackHole1/chimein/ci.yml?branch=main&label=ci" alt="CI"></a>
  <a href="https://github.com/BlackHole1/chimein/releases"><img src="https://img.shields.io/github/v/release/BlackHole1/chimein" alt="Release"></a>
  <a href="https://www.npmjs.com/package/@chimein/astro"><img src="https://img.shields.io/npm/v/%40chimein%2Fastro?label=%40chimein%2Fastro" alt="npm"></a>
  <a href="https://pkg.go.dev/github.com/BlackHole1/chimein/cli"><img src="https://pkg.go.dev/badge/github.com/BlackHole1/chimein/cli.svg" alt="Go Reference"></a>
  <img src="https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare Workers and D1">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/BlackHole1/chimein" alt="License"></a>
</p>

<p align="center">
  <b>English</b> | <a href="docs/readme/README.zh-CN.md">简体中文</a> | <a href="docs/readme/README.zh-TW.md">繁體中文</a> | <a href="docs/readme/README.ja.md">日本語</a>
</p>

A name, an email, a comment. chimein is a comment system for personal blogs that runs on one
Cloudflare Worker and one D1 database, both yours. Inspired by
[Your personal blog should have comments](https://medv.io/blog/your-personal-blog-should-have-comments).

## Highlights

- **Yours**: no login, no third-party embed, no tracker. Free tier friendly.
- **Good for SEO**: comments are baked into your static HTML at build time.
- **Premoderation**: nothing goes public until you approve it from the terminal.
- **Replies and likes**, nested up to 3 levels, without accounts.
- **Nothing typed is lost**: drafts, name and email survive a reload.
- **10 themes, 10 palettes**, and plain CSS variables to make your own.
- **Small**: a 10 kB gzipped script with no dependencies. Works with Astro, Hugo or any HTML page.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/flow-dark.png">
  <img src="docs/assets/flow-light.png" alt="A reader writes, you approve, the build bakes it in, the widget catches up" width="100%">
</picture>

## Themes

A theme is a layout, a palette is six colors, and any theme works with any palette.
[See them all](docs/appearance.md).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/themes-dark.png">
  <img src="docs/assets/themes-light.png" alt="The 10 themes: plaintext, marginalia, thread, stamp, bubble, card, timeline, compact, forum, quote" width="100%">
</picture>

## Quick start

**1. Deploy the Worker** (Node 22.18+ and [Vite+](https://viteplus.dev))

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

For comments in your static HTML, use the [Astro component or the Hugo partial](docs/integrations.md).

**3. Moderate**

```bash
go install github.com/BlackHole1/chimein/cli/cmd/chimein@latest
chimein login --endpoint https://comments.example.com
chimein review
```

Prebuilt binaries are on the [releases page](https://github.com/BlackHole1/chimein/releases).

## Documentation

| Guide                                  | What is in it                                   |
| -------------------------------------- | ----------------------------------------------- |
| [Deploy and configure](docs/deploy.md) | Every option, per-language rules, rate limiting |
| [Integrations](docs/integrations.md)   | Astro, Hugo, plain HTML, scheduled rebuilds     |
| [Appearance](docs/appearance.md)       | Themes, palettes, light and dark, your own CSS  |
| [CLI](cli/README.md)                   | Every moderation command                        |
| [HTTP API](docs/api.md)                | The routes behind the widget and the CLI        |
| [Contributing](CONTRIBUTING.md)        | Run it locally, repository layout               |

## License

[MIT](LICENSE)

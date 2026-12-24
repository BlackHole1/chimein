# Contributing

**English** | [简体中文](docs/zh-CN/contributing.md) | [繁體中文](docs/zh-TW/contributing.md) | [日本語](docs/ja/contributing.md)

Issues and pull requests are welcome. Everything in the repository is written in English; the
translations in `docs/readme/` and `docs/<language>/`, and the words of their pictures in
`design/locales.ts` the site text in `website/src/i18n/` and the admin page text in
`packages/admin/src/i18n/`, are the one exception. When you change the README or a guide, update its
translations in the same pull request.

## Develop

Requires Node 22.18+, [Vite+](https://viteplus.dev) (`vp`) and Go 1.27+ for the CLI.

```bash
vp install
vp run dev            # Worker on http://127.0.0.1:8787 with a local D1 database
vp run admin          # the admin page on http://localhost:5173/admin/, next to vp run dev
vp run test           # all unit tests
vp check              # format, lint, type check
vp run design         # preview every theme and palette in design/themes.html
vp run shots          # retake the pictures in docs/assets, in every language (needs Chrome)
vp run ready          # what CI runs: check, test, build
```

Create `packages/worker/.dev.vars` with `ADMIN_TOKEN=dev-token` and run
`vp run --filter @chimein-js/worker migrate:local` once before the first `vp run dev`.

## Repository layout

| Path                | What it is                                                              |
| ------------------- | ----------------------------------------------------------------------- |
| `packages/core`     | Config, word counting, validation, i18n and the HTML renderer           |
| `packages/worker`   | The Cloudflare Worker: public API, admin API, D1 migrations             |
| `packages/widget`   | The browser script that hydrates the HTML and handles posting and likes |
| `packages/admin`    | The admin page at `/admin/`: React and [coss ui](https://coss.com/ui)   |
| `packages/astro`    | Astro component                                                         |
| `integrations/hugo` | Hugo partial                                                            |
| `cli`               | `chimein`, the moderation CLI (Go)                                      |
| `examples`          | Minimal Astro and Hugo sites, and a scheduled rebuild workflow          |
| `website`           | The site at chimein.bugs.cc: Astro, static, with a Worker in the page   |
| `design`            | The theme preview and the pages the README pictures are taken from      |
| `docs`              | Guides, pictures, and the translations of the README and the guides     |

## Changing how it looks

Themes live in `packages/widget/src/styles/themes/`, palettes in `packages/widget/src/palettes.ts`.
After a visual change, run `vp run design` to check every theme with every palette, then
`vp run shots` so the pictures in the docs match.

The admin page is separate from the themes. The components in `packages/admin/src/components/ui/` are
copied from coss ui as they are, so change how they are used, not the files.

## Releases

See [the release workflow](.github/workflows/release.yml): set the same version in every
`package.json`, merge, then push a `vX.Y.Z` tag.

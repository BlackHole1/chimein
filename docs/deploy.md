# Deploy and configure

**English** | [简体中文](zh-CN/deploy.md) | [繁體中文](zh-TW/deploy.md) | [日本語](ja/deploy.md)

## Deploy the Worker

Requires Node 22.18+ and [Vite+](https://viteplus.dev) (`vp`).

```bash
git clone https://github.com/BlackHole1/chimein && cd chimein
vp install
cd packages/worker
npx wrangler d1 create chimein          # copy the database_id into wrangler.jsonc
vp run migrate                          # create the tables
npx wrangler secret put ADMIN_TOKEN     # any long random string, used by the CLI
vp run deploy
```

The Worker serves the API, the widget (`/chimein.js`) and its stylesheet (`/chimein.css`) from the
same origin.

Comments are plain text. There are no uploads, and URLs become `rel="ugc nofollow"` links. Every
rule below is enforced by the Worker, not only by the form.

## Configure

Edit `packages/worker/chimein.config.ts`. Everything is optional.

| Option             | Default      | Meaning                                                                    |
| ------------------ | ------------ | -------------------------------------------------------------------------- |
| `fields.name`      | `"optional"` | `"optional"`, `"required"` or `"hidden"`                                   |
| `fields.email`     | `"optional"` | Same. Emails are never sent to browsers.                                   |
| `minWords`         | `2`          | Minimum number of words. "你好" is 2, "hello world" is 2.                  |
| `showMinWordsHint` | `false`      | Show the rule in the textarea placeholder                                  |
| `maxLength`        | `5000`       | Maximum length in characters                                               |
| `premoderation`    | `true`       | Hold comments until you approve them. `false` publishes them at once.      |
| `maxDepth`         | `3`          | Nesting levels. `1` turns replies off.                                     |
| `likes`            | `true`       | Show the like button                                                       |
| `rateLimit`        | `true`       | Use the Rate Limiting binding when it is bound                             |
| `sort`             | `"oldest"`   | Order of top level comments                                                |
| `formPosition`     | `"top"`      | Form above or below the thread                                             |
| `allowedOrigins`   | `["*"]`      | Origins allowed to call the API from a browser                             |
| `defaultLocale`    | `"en"`       | Used when the page does not announce a language                            |
| `locales`          | `{}`         | Per language overrides of `minWords`, `showMinWordsHint` and any UI string |

```ts
export default defineConfig({
  fields: { name: "required", email: "hidden" },
  locales: {
    zh: { minWords: 4, showMinWordsHint: true },
    en: { strings: { submit: "Send" } },
  },
});
```

English, Simplified Chinese, Traditional Chinese and Japanese strings are built in. The widget uses
the `lang` attribute of the page.

Rate limiting is configured in `wrangler.jsonc` (`ratelimits`). The limit applies per visitor,
separately for posting and liking. Remove the binding or set `rateLimit: false` to turn it off.

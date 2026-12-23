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
| `selfDelete`       | `true`       | Let visitors delete their own comments                                     |
| `privateComments`  | `false`      | Offer a checkbox that sends a comment to you alone                         |
| `rateLimit`        | `true`       | Use the Rate Limiting binding when it is bound                             |
| `sort`             | `"oldest"`   | Order of top level comments                                                |
| `formPosition`     | `"top"`      | Form above or below the thread                                             |
| `credit`           | `true`       | Show a small "Made with chimein" link under the comments                   |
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
separately for posting, liking and deleting. Remove the binding or set `rateLimit: false` to turn it off.

## Deleting your own comment

Every new comment comes with a token, which the browser keeps in localStorage. It deletes that one
comment, so the delete button appears only in the browser the comment was written in. A comment with
replies keeps its place and loses its text, name and email. A page built with the comment keeps it in its static HTML until the next build, and the widget takes it out as soon as it loads.

`selfDelete: false` makes the Worker refuse every deletion and stop handing out tokens. To hide the
button and leave the Worker as it is,
[turn it off on the site](integrations.md#turning-the-delete-button-off) instead.

## Private comments

`privateComments: true` adds a checkbox to the form: "Only the site owner can see this". A private
comment is never published, not even after you approve it. You read it with the
[CLI](../cli/README.md) (`chimein list --private`), and its author keeps seeing it in their own
browser, marked "Private".

## Upgrading

A new version can change the database. Apply the migrations before you deploy it:

```bash
cd packages/worker
vp run migrate
vp run deploy
```

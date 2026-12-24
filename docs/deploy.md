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
npx wrangler secret put ADMIN_TOKEN     # any long random string, your key to moderation
vp run deploy
```

The Worker serves the API, the widget (`/chimein.js`), its stylesheet (`/chimein.css`) and the
[admin page](#admin-page) (`/admin/`) from the same origin.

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

## Admin page

Open `/admin/` on your Worker, for example `https://comments.example.com/admin/`, and sign in with the
`ADMIN_TOKEN`. There you can:

- see how many comments arrived in the last 7, 30 or 90 days, and on which pages
- approve, reject and delete comments, one by one or several at once
- narrow the list to one status, one page of your site, or private comments

Comments are grouped by the page they were written on. Each group links to its page on the first
address of `allowedOrigins` in [the config](#configure), leaving out `*` and localhost, so put your
site first. With no such address there are no links.

The page is in English, Simplified Chinese, Traditional Chinese and Japanese. It starts in the
language of your browser, and the menu changes it. Everything it does can also be done with the
[CLI](../cli/README.md), apart from the reports.

The browser keeps the token until you close the tab. "Stay signed in on this device" keeps it in
localStorage until you sign out, so leave that off on a shared computer. To sign out every device,
the CLI included, set a new token with `npx wrangler secret put ADMIN_TOKEN`.

Unless the secret `CHIMEIN_SALT` is set, the token also goes into the hash that tells one visitor
from another. After a change, readers can then like a comment again that they already liked, and can
no longer take the old like back. To prevent that, set `CHIMEIN_SALT` to the old token first, with
`npx wrangler secret put CHIMEIN_SALT`. If it is already set, leave it as it is: changing it has the
same effect.

## Deleting your own comment

Every new comment comes with a token, which the browser keeps in localStorage. It deletes that one
comment, so the delete button appears only in the browser the comment was written in. A comment with
replies keeps its place and loses its text, name and email. A page built with the comment keeps it in its static HTML until the next build, and the widget takes it out as soon as it loads.

`selfDelete: false` makes the Worker refuse every deletion and stop handing out tokens. To hide the
button and leave the Worker as it is,
[turn it off on the site](integrations.md#turning-the-delete-button-off) instead.

## Private comments

`privateComments: true` adds a checkbox to the form: "Only the site owner can see this". A private
comment is never published, not even after you approve it. You read it on the
[admin page](#admin-page) or with the [CLI](../cli/README.md) (`chimein list --private`), and its
author keeps seeing it in their own browser, marked "Private".

## Upgrading

A new version can change the database. Apply the migrations before you deploy it:

```bash
cd packages/worker
vp run migrate
vp run deploy
```

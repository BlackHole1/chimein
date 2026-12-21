# デプロイと設定

[English](../deploy.md) | [简体中文](../zh-CN/deploy.md) | [繁體中文](../zh-TW/deploy.md) | **日本語**

## Worker をデプロイする

Node 22.18 以上と [Vite+](https://viteplus.dev) (`vp`) が必要です。

```bash
git clone https://github.com/BlackHole1/chimein && cd chimein
vp install
cd packages/worker
npx wrangler d1 create chimein          # database_id を wrangler.jsonc に書き込む
vp run migrate                          # テーブルを作成する
npx wrangler secret put ADMIN_TOKEN     # 十分に長いランダムな文字列。CLI が使う
vp run deploy
```

Worker は API、ウィジェット (`/chimein.js`)、そのスタイルシート (`/chimein.css`) を同じオリジンから配信します。

コメントはプレーンテキストです。アップロード機能はなく、URL は `rel="ugc nofollow"` 付きのリンクになります。以下のルールはすべて、フォームだけでなく Worker が強制します。

## 設定する

`packages/worker/chimein.config.ts` を編集します。すべて省略できます。

| オプション         | デフォルト   | 意味                                                                   |
| ------------------ | ------------ | ---------------------------------------------------------------------- |
| `fields.name`      | `"optional"` | `"optional"`、`"required"`、`"hidden"` のいずれか                      |
| `fields.email`     | `"optional"` | 同上。メールアドレスがブラウザに送られることはありません。             |
| `minWords`         | `2`          | 最小の語数。"你好" は 2、"hello world" も 2 です。                     |
| `showMinWordsHint` | `false`      | このルールを textarea のプレースホルダーに表示する                     |
| `maxLength`        | `5000`       | 最大の長さ (文字数)                                                    |
| `premoderation`    | `true`       | 承認されるまでコメントを非表示にする                                   |
| `maxDepth`         | `3`          | ネストの階層数。`1` にすると返信が無効になります。                     |
| `likes`            | `true`       | いいねボタンを表示する                                                 |
| `rateLimit`        | `true`       | Rate Limiting バインディングがバインドされていれば使う                 |
| `sort`             | `"oldest"`   | トップレベルのコメントの並び順                                         |
| `formPosition`     | `"top"`      | フォームをスレッドの上に置くか下に置くか                               |
| `allowedOrigins`   | `["*"]`      | ブラウザから API を呼び出せるオリジン                                  |
| `defaultLocale`    | `"en"`       | ページが言語を示していないときに使う                                   |
| `locales`          | `{}`         | `minWords`、`showMinWordsHint`、任意の UI 文字列を言語ごとに上書きする |

```ts
export default defineConfig({
  fields: { name: "required", email: "hidden" },
  locales: {
    zh: { minWords: 4, showMinWordsHint: true },
    en: { strings: { submit: "Send" } },
  },
});
```

英語、簡体字中国語、繁体字中国語、日本語の文字列を内蔵しています。ウィジェットはページの `lang` 属性に従います。

レート制限は `wrangler.jsonc` (`ratelimits`) で設定します。制限は訪問者ごとに、投稿といいねで別々に適用されます。無効にするには、バインディングを削除するか `rateLimit: false` を設定します。

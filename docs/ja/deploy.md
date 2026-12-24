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
npx wrangler secret put ADMIN_TOKEN     # 十分に長いランダムな文字列。管理時のログインに使う
vp run deploy
```

Worker は API、ウィジェット (`/chimein.js`)、そのスタイルシート (`/chimein.css`)、[管理ページ](#管理ページ) (`/admin/`) を同じオリジンから配信します。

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
| `premoderation`    | `true`       | 承認するまでコメントを保留する。`false` にするとすぐに公開される       |
| `maxDepth`         | `3`          | ネストの階層数。`1` にすると返信が無効になります。                     |
| `likes`            | `true`       | いいねボタンを表示する                                                 |
| `selfDelete`       | `true`       | 訪問者が自分のコメントを削除できるようにする                           |
| `privateComments`  | `false`      | コメントをあなただけに送るチェックボックスをフォームに表示する         |
| `rateLimit`        | `true`       | Rate Limiting バインディングがバインドされていれば使う                 |
| `sort`             | `"oldest"`   | トップレベルのコメントの並び順                                         |
| `formPosition`     | `"top"`      | フォームをスレッドの上に置くか下に置くか                               |
| `credit`           | `true`       | コメント欄の下に小さなリンク「chimein で動いています」を表示する       |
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

レート制限は `wrangler.jsonc` (`ratelimits`) で設定します。制限は訪問者ごとに、投稿、いいね、削除で別々に適用されます。無効にするには、バインディングを削除するか `rateLimit: false` を設定します。

## 管理ページ

Worker の `/admin/` (たとえば `https://comments.example.com/admin/`) を開き、`ADMIN_TOKEN` でログインします。ここでは次のことができます。

- 直近 7 日、30 日、90 日に届いたコメントの数と、多く届いたページの確認
- コメントの承認、却下、削除 (1 件ずつ、またはまとめて)
- ステータスやサイト内のページによる絞り込み、非公開コメントだけの表示

コメントは、書き込まれたページごとにまとまって並びます。各グループには、そのページへのリンクが付きます。リンク先のサイトは[設定](#設定する)の `allowedOrigins` のうち、`*` と localhost を除いた最初のアドレスです。自分のサイトを先頭に書いてください。該当するアドレスがなければ、リンクは付きません。

表示言語は英語、簡体字中国語、繁体字中国語、日本語です。最初はブラウザの言語に従い、メニューから切り替えられます。統計を除き、ここでできることはすべて [CLI](cli.md) でもできます。

トークンは、タブを閉じるとブラウザから消えます。「この端末でログインしたままにする」を選ぶと、ログアウトするまで localStorage に保存されるため、共用のパソコンでは選ばないでください。CLI も含めてすべての端末をログアウトさせるには、`npx wrangler secret put ADMIN_TOKEN` で新しいトークンを設定します。

シークレット `CHIMEIN_SALT` を設定していない場合、このトークンは訪問者を区別するためのハッシュにも使われます。その状態でトークンを変更すると、読者はいいね済みのコメントにもう一度いいねできるようになり、以前のいいねは取り消せなくなります。これを防ぐには、先に `npx wrangler secret put CHIMEIN_SALT` で `CHIMEIN_SALT` に古いトークンを設定してください。すでに設定している場合は、そのまま変更しないでください。変更すると同じことが起こります。

## 自分のコメントを削除する

新しいコメントにはトークンが付いてきて、ブラウザが localStorage に保存します。削除できるのはそのコメント 1 件だけなので、削除ボタンはコメントを書いたブラウザにしか表示されません。返信のあるコメントは場所が残り、本文、名前、メールアドレスが消去されます。ビルド時に静的 HTML に書き込まれたコメントは次のビルドまで残りますが、ウィジェットが読み込まれるとすぐにページから取り除かれます。

`selfDelete: false` にすると、Worker はすべての削除を拒否し、トークンも発行しなくなります。Worker はそのままでボタンだけを隠したい場合は、[サイト側で非表示にします](integrations.md#削除ボタンを非表示にする)。

## 非公開コメント

`privateComments: true` にすると、フォームに「サイト管理者にのみ表示」というチェックボックスが加わります。非公開コメントは、承認しても公開されることはありません。あなたは[管理ページ](#管理ページ)か [CLI](cli.md) (`chimein list --private`) で読み、投稿者のブラウザには「非公開」のバッジ付きで表示され続けます。

## アップグレード

新しいバージョンではデータベースが変わることがあります。デプロイの前にマイグレーションを適用します。

```bash
cd packages/worker
vp run migrate
vp run deploy
```

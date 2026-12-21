# サイトに chimein を追加する

[English](../integrations.md) | [简体中文](../zh-CN/integrations.md) | [繁體中文](../zh-TW/integrations.md) | **日本語**

3 つの方法はどれも、同じ[外観のオプション](appearance.md)を受け付けます。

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

[`integrations/hugo/layouts/partials/`](../../integrations/hugo/layouts/partials) にある `chimein.html` と `chimein-export.html` を、サイトの `layouts/partials/` にコピーし (Hugo 0.156 以上)、次のように設定します。

```toml
[params.chimein]
api = "https://comments.example.com"
light = "solarized-light" # 省略可。「外観」を参照
dark = "dracula"
```

```go-html-template
{{ partial "chimein.html" . }}
```

## それ以外

```html
<section data-chimein data-api="https://comments.example.com"></section>
<link rel="stylesheet" href="https://comments.example.com/chimein.css" />
<script defer src="https://comments.example.com/chimein.js"></script>
```

この方法では、すべてをブラウザで描画します。コメントを静的 HTML に含めるには、ビルド時に `/api/comments.html?page=/your/page/` (1 ページ分) または `/api/export?html=1` (サイト全体) を取得し、結果をページに埋め込みます。JavaScript 製のジェネレーター向けに、`@chimein-js/core` が `fetchExport` と `renderPage` をエクスポートしています。

## 削除ボタンを非表示にする

[Worker の設定](deploy.md#設定する) で `selfDelete` を無効にしていなければ、読者は自分のコメントを削除できます。Worker はそのままで、サイト側でボタンだけを隠すには次のようにします。

| 場所  | 方法                                              |
| ----- | ------------------------------------------------- |
| Astro | `<Comments selfDelete={false} />`                 |
| Hugo  | `[params.chimein]` に `selfDelete = false` を書く |
| HTML  | section に `data-self-delete="off"` を付ける      |

これはボタンを隠すだけです。Worker 側でも `selfDelete` を無効にしないかぎり、コメントのトークンを持つ人からの削除は受け付けられます。

## 描画の仕組み

1. **ビルド時**: 組み込みが公開されているコメントをすべて 1 回のリクエストでダウンロードし、完成した HTML を各ページに書き込みます。コメントのないページにもフォームは入ります。
2. **ブラウザ内**: ウィジェットがそのページの現在のコメントを取得します。ビルド以降に変更があればスレッドを再描画し、なければ HTML には手を加えません。
3. **自分のコメント**: `premoderation` が有効なとき (既定)、投稿したコメントは localStorage に保存され、「承認待ち」のバッジ付きで投稿者本人にだけ表示されます。次回以降の訪問時に、ウィジェットが ID を使って Worker にステータスを問い合わせます。承認されたコメントは通常のコメントになり、却下されたコメントには「非承認」と表示されます。`premoderation` を無効にすると、コメントは投稿と同時に公開されます。非公開コメントは localStorage に残り続けます。公開されることがないため、投稿者が見るのはこのコピーです。

コミットをプッシュせずに静的 HTML を最新に保つには、定期的に再ビルドします。[`examples/github-actions/refresh-comments.yml`](../../examples/github-actions/refresh-comments.yml) を参照してください。

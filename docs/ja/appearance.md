# 外観

[English](../appearance.md) | [简体中文](../zh-CN/appearance.md) | [繁體中文](../zh-TW/appearance.md) | **日本語**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/ja/themes-dark.png">
  <img src="../assets/ja/themes-light.png" alt="10 のテーマ" width="100%">
</picture>

選ぶものは互いに独立した 2 つです。**テーマ**はレイアウトを、**パレット**は色を決めます。どちらも同じマークアップに対する CSS なので、切り替えても書き込み済みの HTML は変わりません。

| オプション | セクションの属性       | デフォルト       | 意味                                                  |
| ---------- | ---------------------- | ---------------- | ----------------------------------------------------- |
| `theme`    | `data-chimein-theme`   | `"plaintext"`    | レイアウト                                            |
| `light`    | `data-chimein-light`   | `"github-light"` | 明るいページで使うパレット                            |
| `dark`     | `data-chimein-dark`    | `"github-dark"`  | 暗いページで使うパレット                              |
| `palette`  | `data-chimein-palette` |                  | パレットを 1 つに固定し、`light` と `dark` を無視する |
| `boxed`    | `data-chimein-boxed`   | `false`          | セクションの背景をパレット自身の背景色で塗る          |

これらのオプションは、Astro では props、Hugo では `[params.chimein]` のキー、素の HTML では属性、`/api/comments.html` と `/api/export` ではクエリパラメーターとして指定します。すべての組み合わせを試すには、リポジトリをクローンして `vp run design` を実行し、`design/themes.html` を開きます。

## テーマ

各画像は、デフォルトの 2 つのパレット `github-light` と `github-dark` でテーマを表示したものです。

### `plaintext`

メーリングリスト風。等幅フォントで装飾はなく、返信は罫線文字のツリーで描かれます。

![plaintext テーマ](../assets/ja/theme-plaintext.png)

### `marginalia`

記事の余白に記したメモ風。セリフ体で、日付は左側にはみ出し、罫線入りの用紙のように見えます。

![marginalia テーマ](../assets/ja/theme-marginalia.png)

### `thread`

丸いアバターを線でつなぐので、会話の形がひと目でわかります。

![thread テーマ](../assets/ja/theme-thread.png)

### `stamp`

太い輪郭線とくっきりした影。ボタンは押すと沈みます。

![stamp テーマ](../assets/ja/theme-stamp.png)

### `bubble`

チャット風。コメントはすべて吹き出しになり、フォームはメッセージ入力バーになります。

![bubble テーマ](../assets/ja/theme-bubble.png)

### `card`

コメントごとに柔らかい印象のカード。返信は線からぶら下がる小さめのカードです。

![card テーマ](../assets/ja/theme-card.png)

### `timeline`

1 本の線の上にコメントごとの点が並び、日付が先頭に来ます。変更履歴のような見た目です。

![timeline テーマ](../assets/ja/theme-timeline.png)

### `compact`

長い議論に向いた高密度のレイアウト。メタ情報は小さな 1 行にまとめ、深さはインデントガイドで示します。

![compact テーマ](../assets/ja/theme-compact.png)

### `forum`

イシュートラッカー風。ヘッダー帯の付いたボックスの外側にアバターが置かれます。

![forum テーマ](../assets/ja/theme-forum.png)

### `quote`

コメントはすべて縦線の付いた引用文になり、その下に署名が入ります。

![quote テーマ](../assets/ja/theme-quote.png)

### 書体

テーマは `--chimein-font`、`--chimein-font-size`、`--chimein-line-height` を設定します。サイトの書体を使うには、`.chimein` でこれらを上書きします。たとえば `--chimein-font: inherit` のように指定します。テーマは中国語、日本語、韓国語のフォントを `--chimein-cjk` と `--chimein-cjk-serif` で指定しており、これらはコメント欄の言語に従います。

## パレット

![10 のパレット](../assets/ja/palettes.png)

ライト: `github-light`、`solarized-light`、`gruvbox-light`、`catppuccin-latte`、`rose-pine-dawn`。ダーク: `github-dark`、`dracula`、`nord`、`catppuccin-mocha`、`gruvbox-dark`。

いずれも同名のカラースキームに従っています: [GitHub](https://primer.style/)、[Solarized](https://ethanschoonover.com/solarized/)、[Gruvbox](https://github.com/morhetz/gruvbox)、[Catppuccin](https://catppuccin.com/)、[Rosé Pine](https://rosepinetheme.com/)、[Dracula](https://draculatheme.com/)、[Nord](https://www.nordtheme.com/)。スキーム本来の色が、その背景に置く小さな文字には薄すぎる場合は、色相を保ったまま暗く、または明るくしています。そうした変更はすべて `packages/widget/src/palettes.ts` に記載されています。

**ライトかダークか**は、コメントの背後に何が塗られているかで決まります。スタイルシートはまず、ページ自身の `color-scheme` と、祖先要素にあるよく使われる切り替え指定 (`.dark`、`data-theme="dark"`、`data-bs-theme`、`data-mode`) をもとに判断します。そのうえでウィジェットが実際の背景色を読み取って補正し、サイトがあとで切り替わったときにも同じように補正します。そのため、メディアクエリだけでダークになるページでも、スクリプトが実行された時点で正しい表示になります。スクリプトなしでも正しく表示するには、`:root` に `color-scheme: light dark` を宣言してください。自分で決めるには、セクションに `data-chimein-scheme="light"` または `"dark"` を設定するか、`palette` で固定します。

## 独自のパレット

[Playground](https://chimein.bugs.cc/ja/playground/) ならブラウザで作れます。色を選び、コントラストを確かめて、CSS をコピーするだけです。

パレットは 6 つのカスタムプロパティです。`.chimein` に書いたルールは、スタイルシートの順序にかかわらず、常に内蔵のパレットより優先されます。

```css
/* デフォルトのパレットを調整する */
.chimein {
  --chimein-light-accent: #0b57a4;
  --chimein-dark-accent: #7fb2ff;
}

/* またはパレットを追加し、light="brand" で選択する */
.chimein[data-chimein-light="brand"] {
  --chimein-light-bg: #fffdf7;
  --chimein-light-text: #22201c;
  --chimein-light-muted: #6b665c;
  --chimein-light-border: #d6d0c2;
  --chimein-light-accent: #9a3b0c;
  --chimein-light-danger: #a52a1c;
}
```

ダークのパレットでは、同じ 6 つのプロパティを `--chimein-dark-` プレフィックスで設定します。内蔵のパレットは `packages/widget/src/palettes.ts` にあります。

どのテーマでも読みやすさを保つには、背景に対するコントラストを、テキストは 7、muted、accent、danger の各色は 4.5 に少し余裕を持たせた値にしてください。テーマはこれらの色を `--chimein-surface` の上にも置くためです。`--chimein-surface` は、背景にテキストの色を 6% 混ぜた色です。

## 独自のテーマ

テーマは独自の色を持たず、パレットだけを使います。使えるのは `--chimein-bg`、`--chimein-text`、`--chimein-muted`、`--chimein-border`、`--chimein-accent`、`--chimein-danger` と、そこから派生する `--chimein-field`、`--chimein-surface`、`--chimein-on-accent` です。chimein が知らないテーマ名を指定すると、最小限の骨組み (縦に積まれたコメントと、スタイルのないコントロール) だけになります。これが独自のテーマの出発点です。

```css
.chimein[data-chimein-theme="mine"] {
  --chimein-font: Georgia, serif;

  .chimein-comment {
    border-block-start: 1px solid var(--chimein-border);
  }
  .chimein-button {
    background: var(--chimein-accent);
    color: var(--chimein-on-accent);
  }
}
```

内蔵のテーマを調整したい場合は、セレクターにテーマ名を含めます。テーマ自身のルールは、単純な `.chimein .chimein-avatar` より詳細度が高いため、後者はテーマが指定していないプロパティにしか効きません。

```css
.chimein[data-chimein-theme="thread"] .chimein-avatar {
  border-radius: 4px;
}
```

`packages/widget/src/styles/themes/` にある内蔵のテーマはそれぞれ 130 から 280 行で、ひな形として使えます。

スタイルシートは `light-dark()` と CSS ネストに依存しています。対応ブラウザは Chrome と Edge 123 以上、Firefox 120 以上、Safari 17.5 以上です。

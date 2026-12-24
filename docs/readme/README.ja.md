<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/ja/hero-dark.png">
    <img src="../assets/ja/hero-light.png" alt="chimein: 自分の Cloudflare アカウントで動かす、個人ブログのためのコメントシステム" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/BlackHole1/chimein/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/BlackHole1/chimein/ci.yml?branch=main&label=ci" alt="CI"></a>
  <a href="https://github.com/BlackHole1/chimein/releases"><img src="https://img.shields.io/github/v/release/BlackHole1/chimein" alt="Release"></a>
  <a href="https://www.npmjs.com/package/@chimein-js/astro"><img src="https://img.shields.io/npm/v/%40chimein-js%2Fastro?label=%40chimein-js%2Fastro" alt="npm"></a>
  <a href="https://pkg.go.dev/github.com/BlackHole1/chimein/cli"><img src="https://pkg.go.dev/badge/github.com/BlackHole1/chimein/cli.svg" alt="Go Reference"></a>
  <img src="https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare Workers and D1">
  <a href="../../LICENSE"><img src="https://img.shields.io/github/license/BlackHole1/chimein" alt="License"></a>
</p>

<p align="center">
  <a href="https://chimein.bugs.cc/ja/"><b>ウェブサイト</b></a> | <a href="https://chimein.bugs.cc/ja/playground/"><b>Playground</b></a>
</p>

<p align="center">
  <a href="../../README.md">English</a> | <a href="README.zh-CN.md">简体中文</a> | <a href="README.zh-TW.md">繁體中文</a> | <b>日本語</b>
</p>

名前、メールアドレス、コメント。chimein は個人ブログのためのセルフホスト型コメントシステムで、Cloudflare Worker 1 つと D1 データベース 1 つで動きます。[Your personal blog should have comments](https://medv.io/blog/your-personal-blog-should-have-comments) に着想を得ています。

## 特長

- **データは自分のもの**: ログイン不要、サードパーティの埋め込みなし、トラッカーなし。無料枠で十分に動きます。
- **SEO に強い**: コメントはビルド時に静的 HTML へ書き込まれます。
- **モデレーションは任意**: ブラウザかターミナルで承認するまで新しいコメントを保留することも、すぐに公開することもできます。
- **返信といいね**: 返信は最大 3 階層まで、アカウント不要。
- **削除と非公開**: 読者は自分のコメントを削除できます。有効にすれば、あなただけに届くコメントも送れます。
- **下書きが消えない**: 下書き、名前、メールアドレスは再読み込みしても残ります。
- **10 のテーマと 10 のパレット**: GitHub から Dracula まで。CSS 変数で独自のものも作れます。
- **軽量**: スクリプトは gzip 後 11 kB、依存なし。Astro、Hugo、任意の HTML ページで使えます。

## 仕組み

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/ja/flow-dark.png">
  <img src="../assets/ja/flow-light.png" alt="1 件のコメントを 4 つの画面で: 投稿フォーム、ターミナルでの承認 (任意)、ビルド時にコメントが書き込まれた HTML、表示されたページ (ビルド後のコメントはウィジェットが補う)" width="100%">
</picture>

## テーマ

テーマはレイアウトを、パレットは 6 つの色を決めます。どのテーマもどのパレットとも組み合わせられます。[すべて見る](../ja/appearance.md)。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/ja/themes-dark.png">
  <img src="../assets/ja/themes-light.png" alt="10 のテーマ: plaintext、marginalia、thread、stamp、bubble、card、timeline、compact、forum、quote" width="100%">
</picture>

## クイックスタート

**1. Worker をデプロイする** (Node 22.18 以上と [Vite+](https://viteplus.dev) が必要)

```bash
git clone https://github.com/BlackHole1/chimein && cd chimein
vp install
cd packages/worker
npx wrangler d1 create chimein          # database_id を wrangler.jsonc に書き込む
vp run migrate
npx wrangler secret put ADMIN_TOKEN     # 十分に長いランダムな文字列
vp run deploy
```

**2. ページに追加する**

```html
<section data-chimein data-api="https://comments.example.com"></section>
<link rel="stylesheet" href="https://comments.example.com/chimein.css" />
<script defer src="https://comments.example.com/chimein.js"></script>
```

コメントを静的 HTML に書き込むには、[Astro コンポーネントまたは Hugo partial](../ja/integrations.md) を使ってください。

**3. コメントをモデレーションする、またはモデレーションを無効にする**

事前モデレーションは既定で有効です。コメントは承認すると公開されます。モデレーションが不要なら、[設定](../ja/deploy.md#設定する)で `premoderation: false` を指定すると、コメントはすぐに公開されます。その場合も後から削除できます。

`https://comments.example.com/admin/` を開き、`ADMIN_TOKEN` でログインしてください。[管理ページ](../ja/deploy.md#管理ページ)では簡単な統計も見られます。ターミナルで操作するなら CLI を使います。

```bash
go install github.com/BlackHole1/chimein/cli/cmd/chimein@latest
chimein login --endpoint https://comments.example.com
chimein review
```

ビルド済みのバイナリは [Releases ページ](https://github.com/BlackHole1/chimein/releases)にあります。

## ドキュメント

| ガイド                                    | 内容                                                     |
| ----------------------------------------- | -------------------------------------------------------- |
| [デプロイと設定](../ja/deploy.md)         | すべてのオプション、管理ページ、レート制限               |
| [組み込み](../ja/integrations.md)         | Astro、Hugo、素の HTML、定期的な再ビルド                 |
| [外観](../ja/appearance.md)               | テーマ、パレット、ライトモードとダークモード、独自の CSS |
| [CLI](../ja/cli.md)                       | すべてのモデレーションコマンド                           |
| [HTTP API](../ja/api.md)                  | ウィジェットと CLI が使うエンドポイント                  |
| [コントリビュート](../ja/contributing.md) | ローカル開発とリポジトリの構成                           |

## ライセンス

[MIT](../../LICENSE)

# コントリビュート

[English](../../CONTRIBUTING.md) | [简体中文](../zh-CN/contributing.md) | [繁體中文](../zh-TW/contributing.md) | **日本語**

Issue とプルリクエストを歓迎します。リポジトリ内のものはすべて英語で書かれています。唯一の例外は `docs/readme/` と `docs/<language>/` にある翻訳と、`design/locales.ts` にある翻訳版の画像の文言、`website/src/i18n/` にあるサイトの文言、`packages/admin/src/i18n/` にある管理ページの文言です。README やガイドを変更するときは、同じプルリクエストでその翻訳も更新してください。

## 開発する

Node 22.18 以上と [Vite+](https://viteplus.dev) (`vp`) が必要です。CLI には Go 1.27 以上も必要です。

```bash
vp install
vp run dev            # Worker を http://127.0.0.1:8787 で起動 (ローカルの D1 データベースを使用)
vp run admin          # 管理ページを http://localhost:5173/admin/ で起動 (vp run dev も必要)
vp run test           # すべてのユニットテスト
vp check              # フォーマット、lint、型チェック
vp run design         # すべてのテーマとパレットを design/themes.html でプレビュー
vp run shots          # docs/assets の画像をすべての言語で撮り直す (Chrome が必要)
vp run ready          # CI と同じ内容: check、test、build
```

初めて `vp run dev` を実行する前に、`ADMIN_TOKEN=dev-token` と書いた `packages/worker/.dev.vars` を作成し、`vp run --filter @chimein-js/worker migrate:local` を 1 回実行してください。

## リポジトリの構成

| パス                | 内容                                                                         |
| ------------------- | ---------------------------------------------------------------------------- |
| `packages/core`     | 設定、単語数カウント、バリデーション、i18n、HTML レンダラー                  |
| `packages/worker`   | Cloudflare Worker: 公開 API、管理 API、D1 マイグレーション                   |
| `packages/widget`   | HTML をハイドレートし、投稿といいねを処理するブラウザ用スクリプト            |
| `packages/admin`    | `/admin/` の管理ページ: React と [coss ui](https://coss.com/ui)              |
| `packages/astro`    | Astro コンポーネント                                                         |
| `integrations/hugo` | Hugo partial                                                                 |
| `cli`               | モデレーション用 CLI の `chimein` (Go)                                       |
| `examples`          | 最小構成の Astro サイトと Hugo サイト、定期再ビルドのワークフロー            |
| `website`           | chimein.bugs.cc のサイト: Astro の静的ビルドで、ページ内に模擬 Worker を持つ |
| `design`            | テーマのプレビューと、README の画像の撮影元となるページ                      |
| `docs`              | ガイド、画像、README とガイドの翻訳                                          |

## 見た目を変更する

テーマは `packages/widget/src/styles/themes/` に、パレットは `packages/widget/src/palettes.ts` にあります。見た目を変更したら、`vp run design` ですべてのテーマとパレットの組み合わせを確認し、続けて `vp run shots` を実行してドキュメントの画像を合わせてください。

管理ページはテーマとは別のものです。`packages/admin/src/components/ui/` のコンポーネントは coss ui からそのままコピーしたものなので、調整するときはファイルではなく使い方を変えてください。

## リリース

[リリースワークフロー](../../.github/workflows/release.yml)を参照してください。すべての `package.json` に同じバージョンを設定してマージし、`vX.Y.Z` タグをプッシュします。

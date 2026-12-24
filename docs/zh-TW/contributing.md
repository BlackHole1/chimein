# 參與貢獻

[English](../../CONTRIBUTING.md) | [简体中文](../zh-CN/contributing.md) | **繁體中文** | [日本語](../ja/contributing.md)

歡迎提出 issue 和 pull request。儲存庫裡的一切都以英文撰寫，唯一的例外是 `docs/readme/` 和 `docs/<language>/` 裡的翻譯，`design/locales.ts` 裡翻譯版配圖的文案，`website/src/i18n/` 裡官網的文案，以及 `packages/admin/src/i18n/` 裡管理頁面的文案。修改 README 或任何一份文件時，請在同一個 pull request 裡更新它的翻譯。

## 開發

需要 Node 22.18+、[Vite+](https://viteplus.dev) (`vp`)，CLI 另外需要 Go 1.27+。

```bash
vp install
vp run dev            # Worker 在 http://127.0.0.1:8787，搭配本機 D1 資料庫
vp run admin          # 管理頁面，在 http://localhost:5173/admin/，需同時執行 vp run dev
vp run test           # 全部單元測試
vp check              # 格式化、lint、型別檢查
vp run design         # 在 design/themes.html 預覽每個主題和色調
vp run shots          # 重拍 docs/assets 裡所有語言的圖片 (需要 Chrome)
vp run ready          # CI 執行的內容: check、test、build
```

第一次執行 `vp run dev` 之前，請建立內容為 `ADMIN_TOKEN=dev-token` 的 `packages/worker/.dev.vars`，並執行一次 `vp run --filter @chimein-js/worker migrate:local`。

## 儲存庫結構

| 路徑                | 說明                                                               |
| ------------------- | ------------------------------------------------------------------ |
| `packages/core`     | 設定、字數計算、驗證、i18n 和 HTML 渲染器                          |
| `packages/worker`   | Cloudflare Worker: 公開 API、管理 API、D1 遷移                     |
| `packages/widget`   | 瀏覽器指令碼，負責 hydrate HTML 並處理留言送出和按讚               |
| `packages/admin`    | `/admin/` 的管理頁面: React 和 [coss ui](https://coss.com/ui)      |
| `packages/astro`    | Astro 元件                                                         |
| `integrations/hugo` | Hugo partial                                                       |
| `cli`               | `chimein`，審核用的 CLI (Go)                                       |
| `examples`          | 最精簡的 Astro 和 Hugo 網站，以及定時重新建置的 workflow           |
| `website`           | 官網 chimein.bugs.cc: 以 Astro 靜態建置，頁面裡自帶一個模擬 Worker |
| `design`            | 主題預覽，以及用來拍 README 圖片的頁面                             |
| `docs`              | 文件、圖片，以及 README 和文件的翻譯                               |

## 調整外觀

主題位於 `packages/widget/src/styles/themes/`，色調位於 `packages/widget/src/palettes.ts`。視覺上有變動後，執行 `vp run design` 檢查每個主題搭配每個色調的樣子，再執行 `vp run shots`，讓文件裡的圖片保持一致。

管理頁面和主題是兩套東西。`packages/admin/src/components/ui/` 裡的元件從 coss ui 原樣複製而來，需要調整時改用法，不要改這些檔案。

## 發布

參見[發布 workflow](../../.github/workflows/release.yml): 在每個 `package.json` 裡設定相同的版本號，合併，再推送 `vX.Y.Z` tag。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/zh-TW/hero-dark.png">
    <img src="../assets/zh-TW/hero-light.png" alt="chimein: 個人部落格的留言系統，託管在你的 Cloudflare 帳號上" width="100%">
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
  <a href="https://chimein.bugs.cc/zh-tw/"><b>官網</b></a> | <a href="https://chimein.bugs.cc/zh-tw/playground/"><b>Playground</b></a>
</p>

<p align="center">
  <a href="../../README.md">English</a> | <a href="README.zh-CN.md">简体中文</a> | <b>繁體中文</b> | <a href="README.ja.md">日本語</a>
</p>

名字、信箱、一段話。chimein 是給個人部落格用的自架留言系統，只需要一個 Cloudflare Worker 和一個 D1 資料庫。靈感來自 [Your personal blog should have comments](https://medv.io/blog/your-personal-blog-should-have-comments)。

## 特色

- **資料歸你**: 不用登入，沒有第三方嵌入，沒有追蹤。免費額度就夠用。
- **對 SEO 友善**: 留言在建置時直接寫進靜態 HTML。
- **審核可選**: 可以讓新留言等你在網頁或終端機裡核准後再公開，也可以關掉審核，送出後直接公開。
- **回覆與按讚**: 回覆最多巢狀 3 層，不需要帳號。
- **可刪除，可私密**: 讀者可以刪除自己的留言，開啟後還可以發只有你看得到的留言。
- **草稿會保留**: 草稿、名字和信箱在重新整理後依然還在。
- **10 個主題，10 個色調**: 從 GitHub 到 Dracula，也可以用 CSS 變數打造自己的。
- **輕量**: 指令碼 gzip 後 11 kB，零相依。支援 Astro、Hugo 和任意 HTML 頁面。

## 運作方式

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/zh-TW/flow-dark.png">
  <img src="../assets/zh-TW/flow-light.png" alt="同一則留言的四個畫面: 留言表單、終端機裡的審核 (可選)、建置時寫入留言的 HTML、最終的頁面 (建置之後的新留言由指令碼載入)" width="100%">
</picture>

## 主題

主題決定版面，色調決定 6 個顏色。任何主題都能搭配任何色調。[查看全部](../zh-TW/appearance.md)。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/zh-TW/themes-dark.png">
  <img src="../assets/zh-TW/themes-light.png" alt="10 個主題: plaintext、marginalia、thread、stamp、bubble、card、timeline、compact、forum、quote" width="100%">
</picture>

## 快速開始

**1. 部署 Worker** (需要 Node 22.18+ 和 [Vite+](https://viteplus.dev))

```bash
git clone https://github.com/BlackHole1/chimein && cd chimein
vp install
cd packages/worker
npx wrangler d1 create chimein          # 把 database_id 填進 wrangler.jsonc
vp run migrate
npx wrangler secret put ADMIN_TOKEN     # 任意一段夠長的隨機字串
vp run deploy
```

**2. 加到頁面上**

```html
<section data-chimein data-api="https://comments.example.com"></section>
<link rel="stylesheet" href="https://comments.example.com/chimein.css" />
<script defer src="https://comments.example.com/chimein.js"></script>
```

想把留言寫進靜態 HTML，請使用 [Astro 元件或 Hugo partial](../zh-TW/integrations.md)。

**3. 審核留言，或者關閉審核**

預設開啟審核: 留言要等你核准後才公開。不想審核的話，在[設定](../zh-TW/deploy.md#設定)裡設定 `premoderation: false`，留言送出後直接公開，之後仍然可以刪除。

打開 `https://comments.example.com/admin/`，用你的 `ADMIN_TOKEN` 登入即可審核，[管理頁面](../zh-TW/deploy.md#管理頁面)裡還有簡單的統計。習慣用終端機的話，也可以用 CLI:

```bash
go install github.com/BlackHole1/chimein/cli/cmd/chimein@latest
chimein login --endpoint https://comments.example.com
chimein review
```

[Releases 頁面](https://github.com/BlackHole1/chimein/releases)提供編譯好的執行檔。

## 文件

| 文件                                 | 內容                               |
| ------------------------------------ | ---------------------------------- |
| [部署與設定](../zh-TW/deploy.md)     | 全部設定項、管理頁面、限流         |
| [整合](../zh-TW/integrations.md)     | Astro、Hugo、純 HTML、定時重新建置 |
| [外觀](../zh-TW/appearance.md)       | 主題、色調、明暗模式、自訂 CSS     |
| [CLI](../zh-TW/cli.md)               | 全部審核指令                       |
| [HTTP API](../zh-TW/api.md)          | 小工具和 CLI 背後的端點            |
| [參與貢獻](../zh-TW/contributing.md) | 本機開發與儲存庫結構               |

## 授權條款

[MIT](../../LICENSE)

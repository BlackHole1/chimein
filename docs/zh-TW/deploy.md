# 部署與設定

[English](../deploy.md) | [简体中文](../zh-CN/deploy.md) | **繁體中文** | [日本語](../ja/deploy.md)

## 部署 Worker

需要 Node 22.18+ 和 [Vite+](https://viteplus.dev) (`vp`)。

```bash
git clone https://github.com/BlackHole1/chimein && cd chimein
vp install
cd packages/worker
npx wrangler d1 create chimein          # 把 database_id 填進 wrangler.jsonc
vp run migrate                          # 建立資料表
npx wrangler secret put ADMIN_TOKEN     # 任意一段夠長的隨機字串，審核時用它登入
vp run deploy
```

Worker 在同一個來源 (origin) 下提供 API、小工具 (`/chimein.js`)、它的樣式表 (`/chimein.css`) 和[管理頁面](#管理頁面) (`/admin/`)。

留言是純文字。不能上傳檔案，URL 會變成帶有 `rel="ugc nofollow"` 的連結。以下每一條規則都由 Worker 強制執行，不只靠表單檢查。

## 設定

編輯 `packages/worker/chimein.config.ts`。所有設定項都可以省略。

| 設定項             | 預設值       | 說明                                                     |
| ------------------ | ------------ | -------------------------------------------------------- |
| `fields.name`      | `"optional"` | `"optional"`、`"required"` 或 `"hidden"`                 |
| `fields.email`     | `"optional"` | 同上。信箱絕不會傳給瀏覽器。                             |
| `minWords`         | `2`          | 最少字數。「你好」算 2，"hello world" 也算 2。           |
| `showMinWordsHint` | `false`      | 在文字輸入框的 placeholder 裡顯示這條規則                |
| `maxLength`        | `5000`       | 最大長度，以字元計                                       |
| `premoderation`    | `true`       | 留言先等你核准再公開。設為 `false` 則送出後直接公開。    |
| `maxDepth`         | `3`          | 巢狀層數。設為 `1` 就會關閉回覆。                        |
| `likes`            | `true`       | 顯示按讚按鈕                                             |
| `selfDelete`       | `true`       | 允許訪客刪除自己的留言                                   |
| `privateComments`  | `false`      | 在表單裡提供一個核取方塊，勾選後留言只會傳給你           |
| `rateLimit`        | `true`       | 已綁定 Rate Limiting 時使用該綁定                        |
| `sort`             | `"oldest"`   | 頂層留言的排序                                           |
| `formPosition`     | `"top"`      | 表單在留言串的上方或下方                                 |
| `credit`           | `true`       | 在留言區底部顯示一行小字連結「由 chimein 驅動」          |
| `allowedOrigins`   | `["*"]`      | 允許從瀏覽器呼叫 API 的來源                              |
| `defaultLocale`    | `"en"`       | 頁面沒有宣告語言時使用                                   |
| `locales`          | `{}`         | 依語言覆寫 `minWords`、`showMinWordsHint` 和任何介面文字 |

```ts
export default defineConfig({
  fields: { name: "required", email: "hidden" },
  locales: {
    zh: { minWords: 4, showMinWordsHint: true },
    en: { strings: { submit: "Send" } },
  },
});
```

內建英文、簡體中文、繁體中文和日文的介面文字。小工具會採用頁面的 `lang` 屬性。

限流在 `wrangler.jsonc` (`ratelimits`) 裡設定。限制以每位訪客為單位，發表留言、按讚和刪除分開計算。移除綁定或設定 `rateLimit: false` 就能關閉。

## 管理頁面

打開 Worker 的 `/admin/`，例如 `https://comments.example.com/admin/`，用 `ADMIN_TOKEN` 登入。在這裡可以:

- 查看最近 7、30 或 90 天收到多少留言，以及集中在哪些頁面
- 核准、拒絕和刪除留言，逐則或批次處理
- 依狀態、依網站上的某個頁面篩選，或只看私密留言

留言依所在的頁面分組。每組都會連結到對應的頁面，網站位址取[設定](#設定)裡 `allowedOrigins` 的第一項 (略過 `*` 和 localhost)，所以請把你的網站寫在最前面。沒有這樣的位址時，不顯示連結。

介面有英文、簡體中文、繁體中文和日文，預設跟隨瀏覽器語言，可以在選單裡切換。除了統計，這裡能做的事用 [CLI](cli.md) 也都能做。

關閉分頁後，瀏覽器就不再保留 token。勾選「在這台裝置上保持登入」後，token 會存在 localStorage 裡，直到你登出，所以在公用電腦上不要勾選。想讓所有裝置 (包括 CLI) 都登出，用 `npx wrangler secret put ADMIN_TOKEN` 換一個新的 token。

如果沒有設定 secret `CHIMEIN_SALT`，區分訪客用的雜湊也會包含這個 token。這時換掉 token，讀者就可以對已經按過讚的留言再按一次讚，也無法收回原來的讚。要避免這種情況，請先用 `npx wrangler secret put CHIMEIN_SALT` 把 `CHIMEIN_SALT` 設為舊的 token。如果已經設定過，請不要更動它，更動會造成同樣的影響。

## 刪除自己的留言

每則新留言都會附帶一個 token，由瀏覽器存在 localStorage 裡。它只能刪除這一則留言，所以刪除按鈕只會出現在寫下這則留言的瀏覽器裡。有回覆的留言會保留位置，但內文、名字和信箱會被清空。已經建置進靜態 HTML 的留言會保留到下次建置，小工具載入後會立即把它從頁面上移除。

`selfDelete: false` 會讓 Worker 拒絕所有刪除請求，也不再發放 token。如果只想隱藏按鈕而不動 Worker，可以改成[在網站上關閉](integrations.md#關閉刪除按鈕)。

## 私密留言

`privateComments: true` 會在表單裡加上一個核取方塊:「僅站長可見」。私密留言永遠不會公開，即使你核准了它也一樣。你在[管理頁面](#管理頁面)或用 [CLI](cli.md) (`chimein list --private`) 檢視，作者在自己的瀏覽器裡仍然看得到它，並帶著「私密」標籤。

## 升級

新版本可能會更動資料庫。部署之前先套用遷移:

```bash
cd packages/worker
vp run migrate
vp run deploy
```

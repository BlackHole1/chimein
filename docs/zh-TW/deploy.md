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
npx wrangler secret put ADMIN_TOKEN     # 任意一段夠長的隨機字串，供 CLI 使用
vp run deploy
```

Worker 在同一個來源 (origin) 下提供 API、小工具 (`/chimein.js`) 和它的樣式表 (`/chimein.css`)。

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
| `premoderation`    | `true`       | 核准之前隱藏留言                                         |
| `maxDepth`         | `3`          | 巢狀層數。設為 `1` 就會關閉回覆。                        |
| `likes`            | `true`       | 顯示按讚按鈕                                             |
| `rateLimit`        | `true`       | 已綁定 Rate Limiting 時使用該綁定                        |
| `sort`             | `"oldest"`   | 頂層留言的排序                                           |
| `formPosition`     | `"top"`      | 表單在留言串的上方或下方                                 |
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

限流在 `wrangler.jsonc` (`ratelimits`) 裡設定。限制以每位訪客為單位，發表留言和按讚分開計算。移除綁定或設定 `rateLimit: false` 就能關閉。

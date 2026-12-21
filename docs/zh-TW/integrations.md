# 把 chimein 加到你的網站

[English](../integrations.md) | [简体中文](../zh-CN/integrations.md) | **繁體中文** | [日本語](../ja/integrations.md)

3 種方式都接受同一組[外觀設定項](appearance.md)。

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

把 [`integrations/hugo/layouts/partials/`](../../integrations/hugo/layouts/partials) 裡的 `chimein.html` 和 `chimein-export.html` 複製到你網站的 `layouts/partials/` (Hugo 0.156+)，然後:

```toml
[params.chimein]
api = "https://comments.example.com"
light = "solarized-light" # 選填，參見「外觀」
dark = "dracula"
```

```go-html-template
{{ partial "chimein.html" . }}
```

## 其他網站

```html
<section data-chimein data-api="https://comments.example.com"></section>
<link rel="stylesheet" href="https://comments.example.com/chimein.css" />
<script defer src="https://comments.example.com/chimein.js"></script>
```

這樣所有內容都在瀏覽器裡渲染。想把留言寫進靜態 HTML，請在建置時抓取 `/api/comments.html?page=/your/page/` (單一頁面) 或 `/api/export?html=1` (整個網站)，再把結果內嵌進頁面。`@chimein-js/core` 匯出了 `fetchExport` 和 `renderPage`，供以 JavaScript 為基礎的產生器使用。

## 關閉刪除按鈕

只要 [Worker 設定](deploy.md#設定) 裡沒有關閉 `selfDelete`，讀者就能刪除自己的留言。如果只想在某個網站上隱藏按鈕，而不動 Worker:

| 位置  | 做法                                            |
| ----- | ----------------------------------------------- |
| Astro | `<Comments selfDelete={false} />`               |
| Hugo  | 在 `[params.chimein]` 下寫 `selfDelete = false` |
| HTML  | 在 section 上加 `data-self-delete="off"`        |

這只是隱藏按鈕。只要持有某則留言的 token，Worker 仍然會接受刪除請求，除非那邊也關閉了 `selfDelete`。

## 渲染流程

1. **建置時**: 整合會用一次請求下載所有公開的留言，並把完成的 HTML 寫進每個頁面。沒有留言的頁面仍然會有表單。
2. **在瀏覽器裡**: 小工具會抓取該頁面目前的留言。建置之後如果有任何變動，就重新渲染留言串，否則不動 HTML。
3. **你自己的留言**: 開啟 `premoderation` 時 (預設開啟)，新留言會存進 localStorage，並帶著「審核中」標籤只顯示給作者本人。之後再造訪時，小工具會依 id 向 Worker 查詢它的狀態。已核准的留言會變成一般留言，被拒絕的則標示為「未通過」。關閉 `premoderation` 後，留言送出後立即公開。私密留言會一直留在 localStorage 裡: 它永遠不會公開，作者看到的就是這一份。

想在不推送 commit 的情況下讓靜態 HTML 保持最新，可以定時重新建置。參見 [`examples/github-actions/refresh-comments.yml`](../../examples/github-actions/refresh-comments.yml)。

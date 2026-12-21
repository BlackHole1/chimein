# 外觀

[English](../appearance.md) | [简体中文](../zh-CN/appearance.md) | **繁體中文** | [日本語](../ja/appearance.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/zh-TW/themes-dark.png">
  <img src="../assets/zh-TW/themes-light.png" alt="10 個主題" width="100%">
</picture>

2 個各自獨立的選擇: **主題**決定版面，**色調**決定顏色。全都是套在同一份標記上的 CSS，所以切換時，建置時寫入的 HTML 完全不變。

| 設定項    | section 上的屬性       | 預設值           | 說明                                     |
| --------- | ---------------------- | ---------------- | ---------------------------------------- |
| `theme`   | `data-chimein-theme`   | `"plaintext"`    | 版面                                     |
| `light`   | `data-chimein-light`   | `"github-light"` | 淺色頁面上的色調                         |
| `dark`    | `data-chimein-dark`    | `"github-dark"`  | 深色頁面上的色調                         |
| `palette` | `data-chimein-palette` |                  | 固定使用一個色調，忽略 `light` 和 `dark` |
| `boxed`   | `data-chimein-boxed`   | `false`          | 在 section 後方塗上色調自己的背景色      |

這些設定項在 Astro 裡是 props，在 Hugo 裡是 `[params.chimein]` 的鍵，在純 HTML 裡是屬性，在 `/api/comments.html` 和 `/api/export` 上則是查詢參數。想試遍每種組合，請 clone 儲存庫，執行 `vp run design`，再開啟 `design/themes.html`。

## 主題

每張圖都以 2 個預設色調 `github-light` 和 `github-dark` 呈現該主題。

### `plaintext`

像郵遞論壇。等寬字型，沒有任何裝飾，回覆用框線字元畫成樹狀。

![plaintext 主題](../assets/zh-TW/theme-plaintext.png)

### `marginalia`

像寫在文章頁邊的筆記。襯線字型，日期懸掛在左側，橫線紙底紋。

![marginalia 主題](../assets/zh-TW/theme-marginalia.png)

### `thread`

圓形頭像由軸線串連，對話的脈絡一目了然。

![thread 主題](../assets/zh-TW/theme-thread.png)

### `stamp`

粗外框搭配硬邊陰影，按鈕按下去會下沉。

![stamp 主題](../assets/zh-TW/theme-stamp.png)

### `bubble`

像聊天室。每則留言都是對話泡泡，表單是訊息輸入列。

![bubble 主題](../assets/zh-TW/theme-bubble.png)

### `card`

每則留言是一張柔和的卡片。回覆是掛在軸線上的較小卡片。

![card 主題](../assets/zh-TW/theme-card.png)

### `timeline`

一條軸線，每則留言一個圓點，日期排在最前面，像變更紀錄。

![timeline 主題](../assets/zh-TW/theme-timeline.png)

### `compact`

緊湊，適合長篇討論。中繼資訊只占一小行，用縮排參考線表示層級。

![compact 主題](../assets/zh-TW/theme-compact.png)

### `forum`

像 issue 追蹤系統。頭像站在方框外，方框帶有標題列。

![forum 主題](../assets/zh-TW/theme-forum.png)

### `quote`

每則留言都是直線旁的一段醒目引文，署名在下方。

![quote 主題](../assets/zh-TW/theme-quote.png)

### 文字排版

主題會設定 `--chimein-font`、`--chimein-font-size` 和 `--chimein-line-height`。在 `.chimein` 上覆寫它們，就能沿用你網站的文字排版，例如 `--chimein-font: inherit`。主題透過 `--chimein-cjk` 和 `--chimein-cjk-serif` 指定中文、日文和韓文字型，它們會跟隨留言區的語言。

## 色調

![10 個色調](../assets/zh-TW/palettes.png)

淺色: `github-light`、`solarized-light`、`gruvbox-light`、`catppuccin-latte`、`rose-pine-dawn`。深色: `github-dark`、`dracula`、`nord`、`catppuccin-mocha`、`gruvbox-dark`。

它們沿用同名的配色方案: [GitHub](https://primer.style/)、[Solarized](https://ethanschoonover.com/solarized/)、[Gruvbox](https://github.com/morhetz/gruvbox)、[Catppuccin](https://catppuccin.com/)、[Rosé Pine](https://rosepinetheme.com/)、[Dracula](https://draculatheme.com/) 和 [Nord](https://www.nordtheme.com/)。配色方案原本的顏色在它的背景上用於小字太淡時，會保留色相並調深或調淺。`packages/widget/src/palettes.ts` 列出了每一處這類調整。

**淺色或深色**取決於留言背後實際塗的是什麼。樣式表先以頁面自身的 `color-scheme` 和祖先元素上常見的切換開關 (`.dark`、`data-theme="dark"`、`data-bs-theme`、`data-mode`) 為準。接著小工具會讀取真正的背景色並加以修正，你的網站之後切換時也一樣。所以只靠媒體查詢變暗的頁面，指令碼一執行完就會正確。在 `:root` 上宣告 `color-scheme: light dark`，沒有指令碼時也會正確。想自己決定，可以在 section 上設定 `data-chimein-scheme="light"` 或 `"dark"`，或用 `palette` 固定一個色調。

## 自訂色調

在 [Playground](https://chimein.bugs.cc/zh-tw/playground/) 裡可以直接調: 選顏色，看對比度，複製 CSS。

一個色調就是 6 個自訂屬性。不論樣式表的順序如何，`.chimein` 上的規則一定優先於內建色調:

```css
/* 調整預設色調 */
.chimein {
  --chimein-light-accent: #0b57a4;
  --chimein-dark-accent: #7fb2ff;
}

/* 或新增一個色調，再用 light="brand" 選用 */
.chimein[data-chimein-light="brand"] {
  --chimein-light-bg: #fffdf7;
  --chimein-light-text: #22201c;
  --chimein-light-muted: #6b665c;
  --chimein-light-border: #d6d0c2;
  --chimein-light-accent: #9a3b0c;
  --chimein-light-danger: #a52a1c;
}
```

深色色調以 `--chimein-dark-` 前綴設定同樣的 6 個屬性。內建色調位於 `packages/widget/src/palettes.ts`。

為了讓每個主題都保持易讀，文字對背景的對比度要達到 7，muted、accent 和 danger 顏色則要達到 4.5 並留一點餘裕: 主題也會把它們放在 `--chimein-surface` 上，也就是混入 6% 文字顏色的背景色。

## 自訂主題

主題本身不使用任何顏色，只用色調: `--chimein-bg`、`--chimein-text`、`--chimein-muted`、`--chimein-border`、`--chimein-accent`、`--chimein-danger`，以及衍生的 `--chimein-field`、`--chimein-surface` 和 `--chimein-on-accent`。chimein 不認得的主題名稱只會得到最基本的骨架 (留言上下堆疊、控制項沒有樣式)，這正是自訂主題的起點:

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

如果只是想調整內建主題，請在選擇器裡寫出主題名稱。主題自身規則的優先權高於單純的 `.chimein .chimein-avatar`，所以後者只會在主題沒有設定的屬性上生效:

```css
.chimein[data-chimein-theme="thread"] .chimein-avatar {
  border-radius: 4px;
}
```

`packages/widget/src/styles/themes/` 裡的內建主題每個 130 到 280 行，很適合當範本。

樣式表仰賴 `light-dark()` 和 CSS 巢狀: Chrome 和 Edge 123+、Firefox 120+、Safari 17.5+。

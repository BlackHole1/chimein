# 外观

[English](../appearance.md) | **简体中文** | [繁體中文](../zh-TW/appearance.md) | [日本語](../ja/appearance.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/zh-CN/themes-dark.png">
  <img src="../assets/zh-CN/themes-light.png" alt="10 个主题" width="100%">
</picture>

有 2 个互相独立的选择: **主题**决定布局，**色调**决定颜色。两者都只是作用在同一份标记上的 CSS，所以切换时已经写进页面的 HTML 不会变。

| 选项      | section 上的属性       | 默认值           | 含义                                     |
| --------- | ---------------------- | ---------------- | ---------------------------------------- |
| `theme`   | `data-chimein-theme`   | `"plaintext"`    | 布局                                     |
| `light`   | `data-chimein-light`   | `"github-light"` | 浅色页面上的色调                         |
| `dark`    | `data-chimein-dark`    | `"github-dark"`  | 深色页面上的色调                         |
| `palette` | `data-chimein-palette` |                  | 固定使用一个色调，忽略 `light` 和 `dark` |
| `boxed`   | `data-chimein-boxed`   | `false`          | 在 section 背后铺上色调自己的背景色      |

这些选项在 Astro 里是 props，在 Hugo 里是 `[params.chimein]` 的键，在纯 HTML 里是属性，在 `/api/comments.html` 和 `/api/export` 上是查询参数。想试遍所有组合，可以克隆仓库，运行 `vp run design`，然后打开 `design/themes.html`。

## 主题

每张图展示该主题在 2 个默认色调 `github-light` 和 `github-dark` 下的样子。

### `plaintext`

像邮件列表。等宽字体，没有任何装饰，回复用框线字符画成一棵树。

![plaintext 主题](../assets/zh-CN/theme-plaintext.png)

### `marginalia`

像写在文章页边的批注。衬线字体，日期悬挂在左侧，带横线的纸面。

![marginalia 主题](../assets/zh-CN/theme-marginalia.png)

### `thread`

圆形头像之间用连线串起来，对话的结构一眼就能看清。

![thread 主题](../assets/zh-CN/theme-thread.png)

### `stamp`

粗描边加硬阴影，按钮可以按下去。

![stamp 主题](../assets/zh-CN/theme-stamp.png)

### `bubble`

像聊天。每条评论是一个对话气泡，表单是一条消息输入栏。

![bubble 主题](../assets/zh-CN/theme-bubble.png)

### `card`

每条评论是一张柔和的卡片。回复是挂在一条连线上的小一号卡片。

![card 主题](../assets/zh-CN/theme-card.png)

### `timeline`

一条竖线，每条评论对应一个圆点，日期排在最前，像更新日志。

![timeline 主题](../assets/zh-CN/theme-timeline.png)

### `compact`

紧凑，适合长讨论。元信息只占一小行，用缩进参考线表示层级。

![compact 主题](../assets/zh-CN/theme-compact.png)

### `forum`

像 issue 跟踪器。头像在框外，框顶有一条标题栏。

![forum 主题](../assets/zh-CN/theme-forum.png)

### `quote`

每条评论是一段带竖线的醒目引文，署名在下方。

![quote 主题](../assets/zh-CN/theme-quote.png)

### 字体

主题会设置 `--chimein-font`、`--chimein-font-size` 和 `--chimein-line-height`；想用你站点自己的字体，就在 `.chimein` 上覆盖它们，例如 `--chimein-font: inherit`。主题通过 `--chimein-cjk` 和 `--chimein-cjk-serif` 指定中文、日文和韩文字体，它们会跟随评论区的语言。

## 色调

![10 个色调](../assets/zh-CN/palettes.png)

浅色: `github-light`、`solarized-light`、`gruvbox-light`、`catppuccin-latte`、`rose-pine-dawn`。深色: `github-dark`、`dracula`、`nord`、`catppuccin-mocha`、`gruvbox-dark`。

它们沿用同名的配色方案: [GitHub](https://primer.style/)、[Solarized](https://ethanschoonover.com/solarized/)、[Gruvbox](https://github.com/morhetz/gruvbox)、[Catppuccin](https://catppuccin.com/)、[Rosé Pine](https://rosepinetheme.com/)、[Dracula](https://draculatheme.com/) 和 [Nord](https://www.nordtheme.com/)。如果某个方案原本的颜色在它的背景上当小字用太淡，就在保持色相的前提下调深或调浅。`packages/widget/src/palettes.ts` 列出了每一处这样的改动。

**浅色还是深色**取决于评论背后实际画的是什么。样式表先依据页面自己的 `color-scheme` 和祖先元素上常见的开关 (`.dark`、`data-theme="dark"`、`data-bs-theme`、`data-mode`) 来判断。随后挂件会读取真实的背景色并加以纠正，站点之后再切换时也一样。所以只靠媒体查询变暗的页面，脚本一运行就是对的；在 `:root` 上声明 `color-scheme: light dark`，没有脚本时也是对的。想自己决定，就在 section 上设置 `data-chimein-scheme="light"` 或 `"dark"`，或者固定一个 `palette`。

## 自定义色调

在 [Playground](https://chimein.bugs.cc/zh-cn/playground/) 里可以直接调: 选颜色，看对比度，复制 CSS。

一个色调就是 6 个自定义属性。无论样式表的先后顺序如何，写在 `.chimein` 上的规则总是优先于内置色调:

```css
/* 调整默认色调 */
.chimein {
  --chimein-light-accent: #0b57a4;
  --chimein-dark-accent: #7fb2ff;
}

/* 或者新增一个色调，用 light="brand" 选中它 */
.chimein[data-chimein-light="brand"] {
  --chimein-light-bg: #fffdf7;
  --chimein-light-text: #22201c;
  --chimein-light-muted: #6b665c;
  --chimein-light-border: #d6d0c2;
  --chimein-light-accent: #9a3b0c;
  --chimein-light-danger: #a52a1c;
}
```

深色色调用 `--chimein-dark-` 前缀设置同样的 6 个属性。内置色调在 `packages/widget/src/palettes.ts` 里。

为了让每个主题都保持可读，文字与背景的对比度要达到 7，muted、accent 和 danger 颜色要达到 4.5 并留一点余量: 主题还会把它们放在 `--chimein-surface` 上，也就是混入了 6% 文字颜色的背景。

## 自定义主题

主题没有自己的颜色，只用色调: `--chimein-bg`、`--chimein-text`、`--chimein-muted`、`--chimein-border`、`--chimein-accent`、`--chimein-danger`，以及派生出来的 `--chimein-field`、`--chimein-surface` 和 `--chimein-on-accent`。chimein 不认识的主题名只会得到最基本的骨架 (评论上下堆叠，控件没有样式)，这正是写自己主题的起点:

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

如果只是想调整内置主题，就在选择器里写上主题名。主题自己的规则比单纯的 `.chimein .chimein-avatar` 优先级更高，所以后者只对主题没有设置的属性生效:

```css
.chimein[data-chimein-theme="thread"] .chimein-avatar {
  border-radius: 4px;
}
```

`packages/widget/src/styles/themes/` 里的内置主题每个 130 到 280 行，很适合当模板。

样式表依赖 `light-dark()` 和 CSS 嵌套: Chrome 和 Edge 123+、Firefox 120+、Safari 17.5+。

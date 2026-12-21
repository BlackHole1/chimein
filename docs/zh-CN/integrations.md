# 把 chimein 接入你的站点

[English](../integrations.md) | **简体中文** | [繁體中文](../zh-TW/integrations.md) | [日本語](../ja/integrations.md)

3 种接入方式用的是同一套[外观选项](appearance.md)。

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

把 [`integrations/hugo/layouts/partials/`](../../integrations/hugo/layouts/partials) 里的 `chimein.html` 和 `chimein-export.html` 复制到你站点的 `layouts/partials/` (Hugo 0.156+)，然后:

```toml
[params.chimein]
api = "https://comments.example.com"
light = "solarized-light" # 可选，见外观文档
dark = "dracula"
```

```go-html-template
{{ partial "chimein.html" . }}
```

## 其他站点

```html
<section data-chimein data-api="https://comments.example.com"></section>
<link rel="stylesheet" href="https://comments.example.com/chimein.css" />
<script defer src="https://comments.example.com/chimein.js"></script>
```

这种方式下所有内容都在浏览器里渲染。想把评论写进静态 HTML，就在构建时请求 `/api/comments.html?page=/your/page/` (单个页面) 或 `/api/export?html=1` (整个站点)，再把结果内联进页面。`@chimein-js/core` 导出了 `fetchExport` 和 `renderPage`，供基于 JavaScript 的生成器使用。

## 关闭删除按钮

只要 [Worker 配置](deploy.md#配置) 里没有关闭 `selfDelete`，读者就能删除自己的评论。如果只想在某个站点上隐藏按钮，而不改 Worker:

| 位置  | 做法                                            |
| ----- | ----------------------------------------------- |
| Astro | `<Comments selfDelete={false} />`               |
| Hugo  | 在 `[params.chimein]` 下写 `selfDelete = false` |
| HTML  | 在 section 上加 `data-self-delete="off"`        |

这只是隐藏按钮。只要持有某条评论的 token，Worker 仍然会接受删除请求，除非那边也关闭了 `selfDelete`。

## 渲染流程

1. **构建时**: 接入代码用 1 次请求下载全部公开的评论，把生成好的 HTML 写进每个页面。没有评论的页面也会带上表单。
2. **浏览器里**: 挂件请求该页面当前的评论。如果构建之后有变化，就重新渲染评论列表，否则不动现有的 HTML。
3. **你自己的评论**: 开启 `premoderation` 时 (默认开启)，新评论存在 localStorage 里，并带着 "审核中" 标记只显示给作者本人。之后再访问时，挂件用 id 向 Worker 查询它的状态。通过的评论变成普通评论，被拒绝的标为 "未通过"。关闭 `premoderation` 后，评论提交后立即公开。私密评论会一直留在 localStorage 里: 它永远不会公开，作者看到的就是这一份。

想让静态 HTML 保持最新又不用推送提交，可以定时重新构建。参见 [`examples/github-actions/refresh-comments.yml`](../../examples/github-actions/refresh-comments.yml)。

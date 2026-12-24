# 参与贡献

[English](../../CONTRIBUTING.md) | **简体中文** | [繁體中文](../zh-TW/contributing.md) | [日本語](../ja/contributing.md)

欢迎提交 issue 和 pull request。仓库里的所有内容都用英文书写，`docs/readme/` 和 `docs/<language>/` 里的译文，`design/locales.ts` 里译文配图的文案，`website/src/i18n/` 里官网的文案，以及 `packages/admin/src/i18n/` 里管理页面的文案，是唯一的例外。修改 README 或某篇文档时，请在同一个 pull request 里更新它的译文。

## 开发

需要 Node 22.18+ 和 [Vite+](https://viteplus.dev) (`vp`)，CLI 还需要 Go 1.27+。

```bash
vp install
vp run dev            # Worker 运行在 http://127.0.0.1:8787，带本地 D1 数据库
vp run admin          # 管理页面，运行在 http://localhost:5173/admin/，需同时运行 vp run dev
vp run test           # 全部单元测试
vp check              # 格式化、lint、类型检查
vp run design         # 在 design/themes.html 里预览每个主题和色调
vp run shots          # 重拍 docs/assets 里所有语言的图片 (需要 Chrome)
vp run ready          # CI 跑的内容: check、test、build
```

首次 `vp run dev` 之前，先创建 `packages/worker/.dev.vars`，内容为 `ADMIN_TOKEN=dev-token`，并运行 1 次 `vp run --filter @chimein-js/worker migrate:local`。

## 仓库结构

| 路径                | 说明                                                               |
| ------------------- | ------------------------------------------------------------------ |
| `packages/core`     | 配置、字数统计、校验、i18n 和 HTML 渲染器                          |
| `packages/worker`   | Cloudflare Worker: 公开 API、管理 API、D1 迁移                     |
| `packages/widget`   | 浏览器脚本，为 HTML 注水并处理发评论和点赞                         |
| `packages/admin`    | `/admin/` 的管理页面: React 和 [coss ui](https://coss.com/ui)      |
| `packages/astro`    | Astro 组件                                                         |
| `integrations/hugo` | Hugo partial                                                       |
| `cli`               | `chimein`，审核用的 CLI (Go)                                       |
| `examples`          | 最小的 Astro 和 Hugo 站点，以及一个定时重新构建的 workflow         |
| `website`           | 官网 chimein.bugs.cc: 用 Astro 静态构建，页面里自带一个模拟 Worker |
| `design`            | 主题预览，以及用来拍 README 图片的页面                             |
| `docs`              | 文档、图片，以及 README 和各篇文档的译文                           |

## 修改外观

主题在 `packages/widget/src/styles/themes/` 里，色调在 `packages/widget/src/palettes.ts` 里。改动视觉效果之后，运行 `vp run design` 检查每个主题与每个色调的组合，再运行 `vp run shots`，让文档里的图片保持一致。

管理页面和主题是两套东西。`packages/admin/src/components/ui/` 里的组件从 coss ui 原样复制而来，需要调整时改用法，不要改这些文件。

## 发布

参见[发布 workflow](../../.github/workflows/release.yml): 在每个 `package.json` 里设置相同的版本号，合并，然后推送 `vX.Y.Z` 标签。

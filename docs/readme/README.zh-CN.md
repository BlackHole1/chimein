<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/zh-CN/hero-dark.png">
    <img src="../assets/zh-CN/hero-light.png" alt="chimein: 属于你自己的博客评论系统，托管在你自己的 Cloudflare 账号上" width="100%">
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
  <a href="https://chimein.bugs.cc/zh-cn/"><b>官网</b></a> | <a href="https://chimein.bugs.cc/zh-cn/playground/"><b>Playground</b></a>
</p>

<p align="center">
  <a href="../../README.md">English</a> | <b>简体中文</b> | <a href="README.zh-TW.md">繁體中文</a> | <a href="README.ja.md">日本語</a>
</p>

名字、邮箱、一段话。chimein 是给个人博客用的自托管评论系统，只需要一个 Cloudflare Worker 和一个 D1 数据库。灵感来自 [Your personal blog should have comments](https://medv.io/blog/your-personal-blog-should-have-comments)。

## 特性

- **数据归你**: 不用登录，没有第三方嵌入，没有追踪。免费额度就够用。
- **对 SEO 友好**: 评论在构建时直接写进静态 HTML。
- **审核可选**: 可以让新评论等你在网页或终端里批准后再公开，也可以关掉审核，提交后直接公开。
- **回复与点赞**: 回复最多嵌套 3 层，不需要账号。
- **可删除，可私密**: 读者可以删除自己的评论，开启后还可以发只有你能看到的评论。
- **草稿不丢**: 草稿、名字和邮箱在刷新后依然还在。
- **10 个主题，10 个色调**: 从 GitHub 到 Dracula，也可以用 CSS 变量写自己的。
- **轻量**: 脚本 gzip 后 11 kB，零依赖。支持 Astro、Hugo 和任意 HTML 页面。

## 工作方式

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/zh-CN/flow-dark.png">
  <img src="../assets/zh-CN/flow-light.png" alt="同一条评论的四个画面: 评论表单、终端里的审核 (可选)、构建时写入评论的 HTML、最终的页面 (构建之后的新评论由脚本加载)" width="100%">
</picture>

## 主题

主题决定布局，色调决定 6 个颜色，两者可以任意组合。[查看全部](../zh-CN/appearance.md)。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/zh-CN/themes-dark.png">
  <img src="../assets/zh-CN/themes-light.png" alt="10 个主题: plaintext、marginalia、thread、stamp、bubble、card、timeline、compact、forum、quote" width="100%">
</picture>

## 快速开始

**1. 部署 Worker** (需要 Node 22.18+ 和 [Vite+](https://viteplus.dev))

```bash
git clone https://github.com/BlackHole1/chimein && cd chimein
vp install
cd packages/worker
npx wrangler d1 create chimein          # 把 database_id 填进 wrangler.jsonc
vp run migrate
npx wrangler secret put ADMIN_TOKEN     # 任意一段足够长的随机字符串
vp run deploy
```

**2. 加到页面上**

```html
<section data-chimein data-api="https://comments.example.com"></section>
<link rel="stylesheet" href="https://comments.example.com/chimein.css" />
<script defer src="https://comments.example.com/chimein.js"></script>
```

想把评论写进静态 HTML，请使用 [Astro 组件或 Hugo partial](../zh-CN/integrations.md)。

**3. 审核评论，或者关闭审核**

默认开启审核: 评论要等你批准后才公开。不想审核的话，在[配置](../zh-CN/deploy.md#配置)里设置 `premoderation: false`，评论提交后直接公开，之后仍然可以删除。

打开 `https://comments.example.com/admin/`，用你的 `ADMIN_TOKEN` 登录即可审核，[管理页面](../zh-CN/deploy.md#管理页面)里还有简单的统计。习惯用终端的话，也可以用 CLI:

```bash
go install github.com/BlackHole1/chimein/cli/cmd/chimein@latest
chimein login --endpoint https://comments.example.com
chimein review
```

[Releases 页面](https://github.com/BlackHole1/chimein/releases)提供编译好的二进制。

## 文档

| 文档                                 | 内容                               |
| ------------------------------------ | ---------------------------------- |
| [部署与配置](../zh-CN/deploy.md)     | 全部配置项、管理页面、限流         |
| [接入](../zh-CN/integrations.md)     | Astro、Hugo、纯 HTML、定时重新构建 |
| [外观](../zh-CN/appearance.md)       | 主题、色调、明暗模式、自定义 CSS   |
| [CLI](../zh-CN/cli.md)               | 全部审核命令                       |
| [HTTP API](../zh-CN/api.md)          | 挂件和 CLI 背后的接口              |
| [参与贡献](../zh-CN/contributing.md) | 本地开发与仓库结构                 |

## 许可证

[MIT](../../LICENSE)

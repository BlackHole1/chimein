# 部署与配置

[English](../deploy.md) | **简体中文** | [繁體中文](../zh-TW/deploy.md) | [日本語](../ja/deploy.md)

## 部署 Worker

需要 Node 22.18+ 和 [Vite+](https://viteplus.dev) (`vp`)。

```bash
git clone https://github.com/BlackHole1/chimein && cd chimein
vp install
cd packages/worker
npx wrangler d1 create chimein          # 把 database_id 填进 wrangler.jsonc
vp run migrate                          # 建表
npx wrangler secret put ADMIN_TOKEN     # 任意一段足够长的随机字符串，CLI 会用到
vp run deploy
```

Worker 在同一个源下提供 API、挂件 (`/chimein.js`) 和它的样式表 (`/chimein.css`)。

评论是纯文本。不能上传文件，URL 会变成带 `rel="ugc nofollow"` 的链接。下面的每条规则都由 Worker 强制执行，而不只是靠表单。

## 配置

编辑 `packages/worker/chimein.config.ts`。所有配置项都可以不填。

| 配置项             | 默认值       | 含义                                                     |
| ------------------ | ------------ | -------------------------------------------------------- |
| `fields.name`      | `"optional"` | `"optional"`、`"required"` 或 `"hidden"`                 |
| `fields.email`     | `"optional"` | 同上。邮箱永远不会发给浏览器。                           |
| `minWords`         | `2`          | 最少字数。"你好" 算 2，"hello world" 也算 2。            |
| `showMinWordsHint` | `false`      | 在输入框的 placeholder 里显示这条规则                    |
| `maxLength`        | `5000`       | 最大长度，按字符计                                       |
| `premoderation`    | `true`       | 评论通过审核前不公开                                     |
| `maxDepth`         | `3`          | 嵌套层数。`1` 表示关闭回复。                             |
| `likes`            | `true`       | 显示点赞按钮                                             |
| `rateLimit`        | `true`       | 绑定了 Rate Limiting 时启用限流                          |
| `sort`             | `"oldest"`   | 顶层评论的排序                                           |
| `formPosition`     | `"top"`      | 表单在评论列表的上方还是下方                             |
| `allowedOrigins`   | `["*"]`      | 允许从浏览器调用 API 的源                                |
| `defaultLocale`    | `"en"`       | 页面没有声明语言时使用                                   |
| `locales`          | `{}`         | 按语言覆盖 `minWords`、`showMinWordsHint` 和任意界面文字 |

```ts
export default defineConfig({
  fields: { name: "required", email: "hidden" },
  locales: {
    zh: { minWords: 4, showMinWordsHint: true },
    en: { strings: { submit: "Send" } },
  },
});
```

内置英文、简体中文、繁体中文和日文的界面文字。挂件根据页面的 `lang` 属性选择语言。

限流在 `wrangler.jsonc` (`ratelimits`) 里配置。限制按访客计算，发评论和点赞分开计。删掉这个绑定或设置 `rateLimit: false` 即可关闭。

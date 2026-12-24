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
npx wrangler secret put ADMIN_TOKEN     # 任意一段足够长的随机字符串，审核时用它登录
vp run deploy
```

Worker 在同一个源下提供 API、挂件 (`/chimein.js`)、它的样式表 (`/chimein.css`) 和[管理页面](#管理页面) (`/admin/`)。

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
| `premoderation`    | `true`       | 评论先等你批准再公开。设为 `false` 则提交后直接公开。    |
| `maxDepth`         | `3`          | 嵌套层数。`1` 表示关闭回复。                             |
| `likes`            | `true`       | 显示点赞按钮                                             |
| `selfDelete`       | `true`       | 允许访客删除自己的评论                                   |
| `privateComments`  | `false`      | 在表单里提供一个复选框，勾选后评论只发给你               |
| `rateLimit`        | `true`       | 绑定了 Rate Limiting 时启用限流                          |
| `sort`             | `"oldest"`   | 顶层评论的排序                                           |
| `formPosition`     | `"top"`      | 表单在评论列表的上方还是下方                             |
| `credit`           | `true`       | 在评论区底部显示一行小字链接 "由 chimein 驱动"           |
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

限流在 `wrangler.jsonc` (`ratelimits`) 里配置。限制按访客计算，发评论、点赞和删除分开计。删掉这个绑定或设置 `rateLimit: false` 即可关闭。

## 管理页面

打开 Worker 的 `/admin/`，例如 `https://comments.example.com/admin/`，用 `ADMIN_TOKEN` 登录。在这里可以:

- 查看最近 7、30 或 90 天收到多少评论，以及集中在哪些页面
- 通过、拒绝和删除评论，逐条或批量处理
- 按状态、按站点上的某个页面筛选，或只看私密评论

评论按所在的页面分组。每组都会链接到对应的页面，站点地址取[配置](#配置)里 `allowedOrigins` 的第一项 (跳过 `*` 和 localhost)，所以请把你的站点写在最前面。没有这样的地址时，不显示链接。

界面有英文、简体中文、繁体中文和日文，默认跟随浏览器语言，可以在菜单里切换。除了统计，这里能做的事用 [CLI](cli.md) 也都能做。

关闭标签页后，浏览器就不再保留 token。勾选 "在这台设备上保持登录" 后，token 会存在 localStorage 里，直到你退出登录，所以在公用电脑上不要勾选。想让所有设备 (包括 CLI) 都退出登录，用 `npx wrangler secret put ADMIN_TOKEN` 换一个新的 token。

如果没有设置 secret `CHIMEIN_SALT`，区分访客用的哈希也会包含这个 token。这时换掉 token，读者就可以给已经赞过的评论再赞一次，也无法取消原来的赞。要避免这种情况，请先用 `npx wrangler secret put CHIMEIN_SALT` 把 `CHIMEIN_SALT` 设为旧的 token。如果已经设置过，请不要改动它，改动会带来同样的影响。

## 删除自己的评论

每条新评论都会带回一个 token，由浏览器存在 localStorage 里。它只能删除这一条评论，所以删除按钮只出现在写下这条评论的浏览器里。有回复的评论会保留位置，但正文、名字和邮箱会被清空。已经构建进静态 HTML 的评论会留到下次构建，挂件加载后会立即把它从页面上移除。

`selfDelete: false` 会让 Worker 拒绝所有删除请求，也不再发放 token。如果只想隐藏按钮而不改 Worker，可以改为[在站点上关闭](integrations.md#关闭删除按钮)。

## 私密评论

`privateComments: true` 会在表单里加一个复选框: "仅站长可见"。私密评论永远不会公开，即使你通过了它也一样。你在[管理页面](#管理页面)或用 [CLI](cli.md) (`chimein list --private`) 查看，作者在自己的浏览器里仍然能看到它，并带着 "私密" 标记。

## 升级

新版本可能会改动数据库。部署之前先应用迁移:

```bash
cd packages/worker
vp run migrate
vp run deploy
```

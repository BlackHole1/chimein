# HTTP API

[English](../api.md) | **简体中文** | [繁體中文](../zh-TW/api.md) | [日本語](../ja/api.md)

Worker 只在一个源上响应。公开接口对 `allowedOrigins` 里的源开放，管理接口需要 `ADMIN_TOKEN`。

| 接口                                     | 用途                                       |
| ---------------------------------------- | ------------------------------------------ |
| `GET /api/comments?page=`                | 某个页面已通过的评论，以及公开配置         |
| `GET /api/comments.html?page=`           | 同上，渲染成 HTML 片段                     |
| `GET /api/export[?html=1]`               | 全部已通过的评论，按页面分组               |
| `POST /api/comments`                     | 创建评论或回复                             |
| `GET /api/status?ids=a,b`                | 你自己评论的审核状态                       |
| `POST` / `DELETE /api/comments/:id/like` | 点赞和取消点赞                             |
| `DELETE /api/comments/:id`               | 用发评论时拿到的 token 删除自己的评论      |
| `/admin/*`                               | 审核，需要 `Authorization: Bearer <token>` |

## 删除自己的评论

`POST /api/comments` 返回评论本身，只要没有关闭 `selfDelete`，还会带一个 token:

```json
{ "comment": { "id": "k3j2x9", "body": "Hello there" }, "token": "9f2c..." }
```

这个 token 只能删除这一条评论。Worker 只保存它的 SHA-256 哈希，所以它只在这次响应里出现一次。带上它就能删除这条评论:

```bash
curl -X DELETE https://comments.example.com/api/comments/k3j2x9 \
  -H "Authorization: Bearer 9f2c..."
```

没有回复的评论会被直接移除，返回 `{ "id": "k3j2x9", "removed": true }`。有回复的评论会保留位置，让讨论还能读下去: 正文、名字和邮箱被清空，返回 `{ "id": "k3j2x9", "removed": false, "comment": { ... } }`，其中评论带有 `deleted: true`。token 不对时返回 `403 forbidden`，关闭 `selfDelete` 后所有请求都返回 `403 delete_disabled`。

## 私密评论

开启 `privateComments` 后，`POST /api/comments` 接受 `"private": true`。这样的评论只有站长能看到: 不论状态如何，任何公开接口都不会返回它，`GET /admin/comments?private=1` 只列出这类评论。没有开启时，请求会以 `422 private_disabled` 被拒绝。

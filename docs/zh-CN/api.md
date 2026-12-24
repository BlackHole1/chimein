# HTTP API

[English](../api.md) | **简体中文** | [繁體中文](../zh-TW/api.md) | [日本語](../ja/api.md)

Worker 只在一个源上响应。公开接口对 `allowedOrigins` 里的源开放，管理接口需要 `ADMIN_TOKEN`。

| 接口                                     | 用途                                                      |
| ---------------------------------------- | --------------------------------------------------------- |
| `GET /api/comments?page=`                | 某个页面已通过的评论，以及公开配置                        |
| `GET /api/comments.html?page=`           | 同上，渲染成 HTML 片段                                    |
| `GET /api/export[?html=1]`               | 全部已通过的评论，按页面分组                              |
| `POST /api/comments`                     | 创建评论或回复                                            |
| `GET /api/status?ids=a,b`                | 你自己评论的审核状态                                      |
| `POST` / `DELETE /api/comments/:id/like` | 点赞和取消点赞                                            |
| `DELETE /api/comments/:id`               | 用发评论时拿到的 token 删除自己的评论                     |
| `/admin/*`                               | 审核和[统计](#统计)，需要 `Authorization: Bearer <token>` |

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

## 统计

`GET /admin/report` 统计最近几天的评论，包含今天。`days` 可取 1 到 366，默认 30。`tz` 是划分日期所用的时区，写 IANA 名称，默认 `UTC`。

```bash
curl "https://comments.example.com/admin/report?days=2&tz=Europe/Berlin" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

```json
{
  "timeZone": "Europe/Berlin",
  "since": 1797980400000,
  "days": [
    { "day": "2026-12-23", "pending": 0, "approved": 1, "rejected": 0 },
    { "day": "2026-12-24", "pending": 1, "approved": 1, "rejected": 0 }
  ],
  "replies": 1,
  "likes": 0,
  "pages": [
    { "page": "/blog/hello/", "comments": 2 },
    { "page": "/about/", "comments": 1 }
  ]
}
```

`days` 里每天都有一项，没有评论的日子也在内。`replies` 和 `likes` 统计的是同一段时间，`pages` 列出评论最多的 10 个页面。已经删除的评论不计入。全部时间的总数在 `GET /admin/stats`。

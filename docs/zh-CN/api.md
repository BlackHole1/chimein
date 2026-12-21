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
| `/admin/*`                               | 审核，需要 `Authorization: Bearer <token>` |

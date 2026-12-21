# HTTP API

[English](../api.md) | [简体中文](../zh-CN/api.md) | **繁體中文** | [日本語](../ja/api.md)

Worker 在單一來源上回應。公開路由開放給 `allowedOrigins` 裡的來源，管理路由需要 `ADMIN_TOKEN`。

| 路由                                     | 用途                                       |
| ---------------------------------------- | ------------------------------------------ |
| `GET /api/comments?page=`                | 頁面的已核准留言，加上公開設定             |
| `GET /api/comments.html?page=`           | 同上，渲染成 HTML 片段                     |
| `GET /api/export[?html=1]`               | 所有已核准的留言，依頁面分組               |
| `POST /api/comments`                     | 建立留言或回覆                             |
| `GET /api/status?ids=a,b`                | 你自己留言的審核狀態                       |
| `POST` / `DELETE /api/comments/:id/like` | 按讚與取消按讚                             |
| `/admin/*`                               | 審核，需要 `Authorization: Bearer <token>` |

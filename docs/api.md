# HTTP API

**English** | [简体中文](zh-CN/api.md) | [繁體中文](zh-TW/api.md) | [日本語](ja/api.md)

The Worker answers on one origin. Public routes are open to the origins in `allowedOrigins`, admin
routes need the `ADMIN_TOKEN`.

| Route                                    | Purpose                                              |
| ---------------------------------------- | ---------------------------------------------------- |
| `GET /api/comments?page=`                | Approved comments of a page plus the public config   |
| `GET /api/comments.html?page=`           | The same, rendered as an HTML fragment               |
| `GET /api/export[?html=1]`               | All approved comments, grouped by page               |
| `POST /api/comments`                     | Create a comment or reply                            |
| `GET /api/status?ids=a,b`                | Moderation status of your own comments               |
| `POST` / `DELETE /api/comments/:id/like` | Like and unlike                                      |
| `/admin/*`                               | Moderation, requires `Authorization: Bearer <token>` |

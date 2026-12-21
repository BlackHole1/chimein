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
| `DELETE /api/comments/:id`               | 用發表留言時拿到的 token 刪除自己的留言    |
| `/admin/*`                               | 審核，需要 `Authorization: Bearer <token>` |

## 刪除自己的留言

`POST /api/comments` 會回傳留言本身，只要沒有關閉 `selfDelete`，還會附上一個 token:

```json
{ "comment": { "id": "k3j2x9", "body": "Hello there" }, "token": "9f2c..." }
```

這個 token 只能刪除這一則留言。Worker 只儲存它的 SHA-256 雜湊，所以它只會在這次回應裡出現一次。帶上它就能刪除這則留言:

```bash
curl -X DELETE https://comments.example.com/api/comments/k3j2x9 \
  -H "Authorization: Bearer 9f2c..."
```

沒有回覆的留言會直接移除，回傳 `{ "id": "k3j2x9", "removed": true }`。有回覆的留言會保留位置，讓討論還能讀下去: 內文、名字和信箱會被清空，回傳 `{ "id": "k3j2x9", "removed": false, "comment": { ... } }`，其中留言帶有 `deleted: true`。token 不對時回傳 `403 forbidden`，關閉 `selfDelete` 後所有請求都回傳 `403 delete_disabled`。

## 私密留言

開啟 `privateComments` 後，`POST /api/comments` 接受 `"private": true`。這樣的留言只有站長看得到: 不論狀態如何，任何公開路由都不會回傳它，`GET /admin/comments?private=1` 只列出這類留言。沒有開啟時，請求會以 `422 private_disabled` 被拒絕。

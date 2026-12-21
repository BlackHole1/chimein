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
| `DELETE /api/comments/:id`               | Delete your own comment with the token it came with  |
| `/admin/*`                               | Moderation, requires `Authorization: Bearer <token>` |

## Deleting your own comment

`POST /api/comments` answers with the comment and, unless `selfDelete` is off, a token:

```json
{ "comment": { "id": "k3j2x9", "body": "Hello there" }, "token": "9f2c..." }
```

The token deletes that one comment and no other. The Worker keeps only a SHA-256 hash of it, so this
answer is the only place it appears. Send it back to delete the comment:

```bash
curl -X DELETE https://comments.example.com/api/comments/k3j2x9 \
  -H "Authorization: Bearer 9f2c..."
```

A comment without replies is removed, and the answer is `{ "id": "k3j2x9", "removed": true }`. A
comment with replies keeps its place so the thread still reads: its text, name and email are erased,
and the answer is `{ "id": "k3j2x9", "removed": false, "comment": { ... } }` with `deleted: true`
on the comment. A wrong token gets `403 forbidden`, and with `selfDelete` off every request gets
`403 delete_disabled`.

## Private comments

With `privateComments` on, `POST /api/comments` takes `"private": true`. The comment then goes to the
site owner alone: no public route returns it, whatever its status, and
`GET /admin/comments?private=1` lists only those. With the setting off the request is refused with
`422 private_disabled`.

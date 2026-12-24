# HTTP API

[English](../api.md) | [简体中文](../zh-CN/api.md) | [繁體中文](../zh-TW/api.md) | **日本語**

Worker は 1 つのオリジンで応答します。公開ルートは `allowedOrigins` のオリジンに開放され、管理ルートには `ADMIN_TOKEN` が必要です。

| ルート                                   | 用途                                                                  |
| ---------------------------------------- | --------------------------------------------------------------------- |
| `GET /api/comments?page=`                | ページの承認済みコメントと公開設定                                    |
| `GET /api/comments.html?page=`           | 同じ内容を HTML フラグメントとして描画したもの                        |
| `GET /api/export[?html=1]`               | すべての承認済みコメント (ページごとにグループ化)                     |
| `POST /api/comments`                     | コメントまたは返信を作成する                                          |
| `GET /api/status?ids=a,b`                | 自分のコメントのモデレーションステータス                              |
| `POST` / `DELETE /api/comments/:id/like` | いいねとその取り消し                                                  |
| `DELETE /api/comments/:id`               | 投稿時に受け取ったトークンで自分のコメントを削除する                  |
| `/admin/*`                               | モデレーションと[統計](#統計)。`Authorization: Bearer <token>` が必要 |

## 自分のコメントを削除する

`POST /api/comments` はコメントを返し、`selfDelete` が無効でなければトークンも返します。

```json
{ "comment": { "id": "k3j2x9", "body": "Hello there" }, "token": "9f2c..." }
```

このトークンで削除できるのは、そのコメント 1 件だけです。Worker は SHA-256 ハッシュしか保存しないため、トークンが現れるのはこのレスポンスだけです。コメントを削除するには、トークンを付けて送ります。

```bash
curl -X DELETE https://comments.example.com/api/comments/k3j2x9 \
  -H "Authorization: Bearer 9f2c..."
```

返信のないコメントは削除され、`{ "id": "k3j2x9", "removed": true }` が返ります。返信のあるコメントは、スレッドが読めるように場所だけが残ります。本文、名前、メールアドレスは消去され、`{ "id": "k3j2x9", "removed": false, "comment": { ... } }` が返り、コメントには `deleted: true` が付きます。トークンが違う場合は `403 forbidden`、`selfDelete` が無効な場合はすべてのリクエストに `403 delete_disabled` が返ります。

## 非公開コメント

`privateComments` が有効なとき、`POST /api/comments` は `"private": true` を受け付けます。そのコメントはサイト管理者にだけ届きます。ステータスにかかわらず公開ルートには現れず、`GET /admin/comments?private=1` で非公開コメントだけを一覧できます。設定が無効なときは `422 private_disabled` で拒否されます。

## 統計

`GET /admin/report` は、今日を含む直近の日数分のコメントを集計します。`days` は 1 から 366 までで、既定は 30 です。`tz` は日付の区切りに使うタイムゾーンで、IANA 名で指定します。既定は `UTC` です。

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

`days` にはコメントのない日も含めて 1 日ごとの項目が入ります。`replies` と `likes` は同じ期間の数で、`pages` にはコメントの多い 10 ページが並びます。削除したコメントは数えません。全期間の合計は `GET /admin/stats` で取得できます。

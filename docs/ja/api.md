# HTTP API

[English](../api.md) | [简体中文](../zh-CN/api.md) | [繁體中文](../zh-TW/api.md) | **日本語**

Worker は 1 つのオリジンで応答します。公開ルートは `allowedOrigins` のオリジンに開放され、管理ルートには `ADMIN_TOKEN` が必要です。

| ルート                                   | 用途                                                   |
| ---------------------------------------- | ------------------------------------------------------ |
| `GET /api/comments?page=`                | ページの承認済みコメントと公開設定                     |
| `GET /api/comments.html?page=`           | 同じ内容を HTML フラグメントとして描画したもの         |
| `GET /api/export[?html=1]`               | すべての承認済みコメント (ページごとにグループ化)      |
| `POST /api/comments`                     | コメントまたは返信を作成する                           |
| `GET /api/status?ids=a,b`                | 自分のコメントのモデレーションステータス               |
| `POST` / `DELETE /api/comments/:id/like` | いいねとその取り消し                                   |
| `/admin/*`                               | モデレーション。`Authorization: Bearer <token>` が必要 |

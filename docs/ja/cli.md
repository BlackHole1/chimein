# chimein CLI

[English](../../cli/README.md) | [简体中文](../zh-CN/cli.md) | [繁體中文](../zh-TW/cli.md) | **日本語**

`chimein` は、コメントシステム chimein の管理用コマンドラインツールです。バックエンドの Cloudflare Worker と通信し、コメントのモデレーション、サーバーの状態確認、静的サイトのビルドに使うコメントのエクスポートを行います。

単一の静的バイナリで、Go 標準ライブラリ以外への依存はありません。

## インストール

```sh
go install github.com/BlackHole1/chimein/cli/cmd/chimein@latest
```

Go 1.27 以上が必要です。チェックアウトしたソースからビルドする場合は次のとおりです。

```sh
cd cli
go build -o chimein ./cmd/chimein
```

## 設定

すべてのコマンドに Worker のベース URL (エンドポイント) が必要です。`export` 以外のコマンドには管理トークンも必要です。この 2 つの値は、それぞれ個別に次の順で探されます。

1. `--endpoint` と `--token` のフラグ
2. 環境変数 `CHIMEIN_ENDPOINT` と `CHIMEIN_TOKEN`
3. 設定ファイル

設定ファイルは、`XDG_CONFIG_HOME` が設定されていれば `$XDG_CONFIG_HOME/chimein/config.json`、そうでなければシステムのユーザー設定ディレクトリ (Linux では `~/.config`、macOS では `~/Library/Application Support`、Windows では `%AppData%`) にある `chimein/config.json` です。

```json
{
  "endpoint": "https://comments.example.com",
  "token": "your-admin-token"
}
```

`chimein login` が、このファイルをモード 0700 のディレクトリの中にモード 0600 で書き込みます。

エンドポイントは `http://` または `https://` で始まる必要があります。末尾のスラッシュは無視され、`https://example.com/comments` のようなパスプレフィックスは保持されます。

これらのフラグは、コマンド名の前にも、後ろの任意の位置にも指定できます。

```sh
chimein --endpoint https://staging.example.com stats
chimein stats --endpoint https://staging.example.com
```

色が付くのは、標準出力がターミナルで、かつ環境変数 `NO_COLOR` が設定されていない場合だけです。

## コマンド

コマンドの一覧は `chimein help` で、個々のコマンドのフラグと使用例は `chimein help <command>` (または `chimein <command> --help`) で確認できます。フラグはコメント ID の前にも後ろにも置けます。ID が `-` で始まる場合は、`chimein show -- -x9Kq` のように `--` の後ろに置いてください。

### login

エンドポイントとトークンを設定ファイルに保存し、サーバーに問い合わせて検証します。

```sh
chimein login --endpoint https://comments.example.com
```

`--token` を省略すると、トークンは標準入力から読み取られるため、シェルの履歴に残りません。入力中のトークンは画面に表示されるので、ファイルから読み込むほうがよいでしょう。

```sh
chimein login --endpoint https://comments.example.com < token.txt
```

ファイルは検証の前に書き込まれます。検証に失敗すると、コマンドはその旨を表示してステータス 1 で終了します。保存された値を置き換えるには、もう一度 `login` を実行してください。

### list (エイリアス: ls)

コメントを新しい順に一覧表示します。デフォルトのステータスは `pending` です。

```sh
chimein list
chimein ls --status all --page /blog/hello/ --limit 20 --offset 20
chimein list --status approved --json
```

| フラグ      | 意味                                                             |
| ----------- | ---------------------------------------------------------------- |
| `--status`  | `pending` (デフォルト)、`approved`、`rejected`、`all` のいずれか |
| `--page`    | このページキーのコメントだけ                                     |
| `--private` | あなただけに送られた非公開コメントだけ                           |
| `--limit`   | 1 から 200。サーバーのデフォルトは 50                            |
| `--offset`  | この件数のコメントをスキップする                                 |
| `--full`    | 約 600 文字を超える本文を切り詰めない                            |
| `--json`    | サーバーのレスポンスを JSON で出力する                           |

出力例:

```
pending   k3j2x9  2h ago (2026-12-21 10:00)
/blog/hello/  Ann <ann@example.com>  3 likes  reply (depth 1)
    Thanks for writing this up, it helped a lot.

1 of 12 pending
```

本文は約 80 桁で折り返されます。長い URL は、コピーできるように 1 行のまま表示されます。コメントの本文は訪問者が書いたものなので、含まれる制御文字はターミナルに送られず、`\u001b` のような目に見えるエスケープとして出力されます。

あなただけに送られたコメントは 2 行目に `private` と表示され、`--private` を付けるとそれだけが一覧されます。このコメントはステータスにかかわらず公開されません。返信が付いたあとに投稿者が削除したコメントは本文なしで、`(deleted by its author, kept for its replies)` と表示されます。

### show

1 件のコメントのすべてのフィールドを表示します。

```sh
chimein show k3j2x9
chimein show k3j2x9 --json
```

### approve と reject

1 つ以上のコメント ID を指定するか、`--all` で承認待ちのコメントすべてを対象にします。`--all` では、まず承認待ちのコメントを集め、`--yes` を付けていなければ確認を求めます。

```sh
chimein approve k3j2x9 p0q8w7
chimein reject k3j2x9
chimein approve --all
chimein reject --all --yes
```

### delete (エイリアス: rm)

コメントを完全に削除します。削除されたコメントへの返信も一緒に削除され、報告される行数にはそれらも含まれます。確認を求める前に、各コメントの投稿者と最初の 1 行が表示されます。`--yes` を付けると確認を省略します。

```sh
chimein delete k3j2x9
chimein rm k3j2x9 p0q8w7 --yes
```

コメントとその返信を一緒に指定しても問題ありません。返信は削除済みとして報告されます。

### review

承認待ちのコメントを、古い順に 1 件ずつ処理します。

```sh
chimein review
chimein review --page /blog/hello/
```

コメントごとに、文字を 1 つ入力して Enter を押します。

| キー | 動作                                |
| ---- | ----------------------------------- |
| `a`  | 承認する                            |
| `r`  | 却下する                            |
| `d`  | 返信ごと完全に削除する (再確認なし) |
| `s`  | スキップして承認待ちのままにする    |
| `q`  | 終了する                            |

最後に集計が表示されます。回答は標準入力から読み取るためパイプで渡すこともでき、入力が終わるとループは正常に終了します。

```sh
printf 'a\na\ns\n' | chimein review
```

`private` と表示されたコメントは、あなただけに送られたものです。承認してもキューから外れるだけで、公開されることはありません。

### stats

承認待ち、承認済み、却下済み、非公開のコメント数と、ページ数を表示します。

```sh
chimein stats
chimein stats --json
```

### config

Worker が実際に使っている設定を、インデントした JSON で出力します。`--json` を付けると、`config` ラッパーを含むサーバーのレスポンス全体を出力します。

```sh
chimein config
chimein config --json
```

### export

公開エクスポートをダウンロードし、サーバーが返した JSON をそのまま書き出します。必要なのはエンドポイントだけでトークンは不要なので、ビルドパイプラインでも安全に実行できます。

```sh
chimein export -o data/chimein.json
chimein export --html --locale zh-CN --theme thread > comments.json
```

| フラグ      | 意味                                                                         |
| ----------- | ---------------------------------------------------------------------------- |
| `--html`    | サーバー側で描画した各ページの HTML を含める                                 |
| `--locale`  | 描画する HTML のロケールタグ                                                 |
| `--theme`   | 描画する HTML でこのテーマ (レイアウト) を使う ([外観](appearance.md)を参照) |
| `--palette` | 描画する HTML でこのパレット (色) に固定する                                 |
| `-o`        | 標準出力の代わりにこのファイルへ書き出す                                     |

Hugo サイトでは、ビルドの前にエクスポートを data ディレクトリへ書き出します。

```sh
CHIMEIN_ENDPOINT=https://comments.example.com chimein export --html -o data/chimein.json
hugo
```

ダウンロードに失敗した場合、既存の出力ファイルは変更されません。スクリプトがすべてのコマンドに同じフラグを渡せるように `--token` も受け付けますが、送信されることはありません。

### version と help

```sh
chimein version
chimein help
chimein help review
```

## JSON 出力

`--json` は、サーバーのレスポンスボディをインデントするだけで、それ以外は変更せずに出力します。そのため、新しいサーバーで追加されたフィールドも失われません。タイムスタンプは Unix エポックからのミリ秒です。

```sh
chimein list --json | jq -r '.comments[].id'
```

## 終了ステータス

| ステータス | 意味                                                                   |
| ---------- | ---------------------------------------------------------------------- |
| 0          | 成功                                                                   |
| 1          | サーバーがエラーを返した、リクエストが失敗した、または確認が拒否された |
| 2          | 使い方の誤り: 不明なコマンドやフラグ、引数の不足や不正                 |

サーバーのエラーは `message (code)` の形式で表示されます。たとえば `Invalid admin token (unauthorized)` です。複数の ID を指定したコマンドは、失敗があっても処理を続け、最後にステータス 1 で終了します。

## 開発

```sh
cd cli
gofmt -l .
go vet ./...
go test ./...
```

テストでは、`net/http/httptest` で作ったプロセス内の偽の Worker に対して、すべてのコマンドを実行します。

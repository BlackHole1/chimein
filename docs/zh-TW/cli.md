# chimein CLI

[English](../../cli/README.md) | [简体中文](../zh-CN/cli.md) | **繁體中文** | [日本語](../ja/cli.md)

`chimein` 是 chimein 留言系統的管理用命令列工具。它和 Cloudflare Worker 後端溝通，用來審核留言、檢視伺服器，以及為靜態網站的建置匯出留言。

它是單一的靜態執行檔，除了 Go 標準函式庫之外沒有任何相依。

## 安裝

```sh
go install github.com/BlackHole1/chimein/cli/cmd/chimein@latest
```

需要 Go 1.27 或更新的版本。也可以改從 clone 下來的原始碼建置:

```sh
cd cli
go build -o chimein ./cmd/chimein
```

## 設定

每個指令都需要你的 Worker 的基底 URL (端點)。除了 `export` 之外，每個指令還需要管理員 token。這 2 個值各自獨立查找，順序如下:

1. 旗標 `--endpoint` 和 `--token`
2. 環境變數 `CHIMEIN_ENDPOINT` 和 `CHIMEIN_TOKEN`
3. 設定檔

設定了 `XDG_CONFIG_HOME` 時，設定檔是 `$XDG_CONFIG_HOME/chimein/config.json`，否則是系統的使用者設定目錄 (Linux 是 `~/.config`，macOS 是 `~/Library/Application Support`，Windows 是 `%AppData%`) 裡的 `chimein/config.json`:

```json
{
  "endpoint": "https://comments.example.com",
  "token": "your-admin-token"
}
```

`chimein login` 會替你寫入這個檔案，權限是 0600，所在目錄是 0700。

端點必須以 `http://` 或 `https://` 開頭。結尾的斜線會被忽略，`https://example.com/comments` 這類路徑前綴則會保留。

旗標可以放在指令名稱之前，也可以放在它之後的任何位置:

```sh
chimein --endpoint https://staging.example.com stats
chimein stats --endpoint https://staging.example.com
```

只有在標準輸出是終端機，而且沒有設定 `NO_COLOR` 環境變數時，才會使用顏色。

## 指令

執行 `chimein help` 查看指令清單，執行 `chimein help <command>` (或 `chimein <command> --help`) 查看單一指令的旗標和範例。旗標可以放在留言 ID 之前或之後。如果 ID 以 `-` 開頭，請把它放在 `--` 之後，例如 `chimein show -- -x9Kq`。

### login

把端點和 token 存進設定檔，再向伺服器驗證。

```sh
chimein login --endpoint https://comments.example.com
```

沒有 `--token` 時，token 會從標準輸入讀取，這樣它就不會留在 shell 的歷史紀錄裡。輸入 token 時畫面會顯示出來，所以從檔案讀入是更好的選擇:

```sh
chimein login --endpoint https://comments.example.com < token.txt
```

檔案會在檢查之前寫入。如果檢查失敗，指令會回報並以狀態碼 1 結束。再執行一次 `login` 就能取代已儲存的值。

### list (別名: ls)

列出留言，最新的在前。預設狀態是 `pending`。

```sh
chimein list
chimein ls --status all --page /blog/hello/ --limit 20 --offset 20
chimein list --status approved --json
```

| 旗標        | 說明                                              |
| ----------- | ------------------------------------------------- |
| `--status`  | `pending` (預設)、`approved`、`rejected` 或 `all` |
| `--page`    | 只列出這個頁面 key 的留言                         |
| `--private` | 只列出只傳給你的私密留言                          |
| `--limit`   | 1 到 200，伺服器預設為 50                         |
| `--offset`  | 略過這麼多則留言                                  |
| `--full`    | 不截斷超過約 600 個字元的內文                     |
| `--json`    | 以 JSON 印出伺服器的回應                          |

輸出範例:

```
pending   k3j2x9  2h ago (2026-12-21 10:00)
/blog/hello/  Ann <ann@example.com>  3 likes  reply (depth 1)
    Thanks for writing this up, it helped a lot.

1 of 12 pending
```

內文大約在 80 欄處換行。長 URL 會保持在同一行，方便複製。留言文字是訪客寫的，所以其中的控制字元會印成 `\u001b` 這類看得見的跳脫序列，而不會送進你的終端機。

只傳給你的留言會在第二行帶上 `private`，`--private` 只列出這類留言。不論狀態如何，這類留言都不會公開。作者刪除了自己的留言而它還有回覆時，這則留言會不帶內文列出，顯示為 `(deleted by its author, kept for its replies)`。

### show

顯示單一留言的所有欄位。

```sh
chimein show k3j2x9
chimein show k3j2x9 --json
```

### approve 和 reject

接受 1 個或多個留言 ID，或用 `--all` 指定所有待審核的留言。使用 `--all` 時會先收集待審核的留言，再請你確認，除非加上 `--yes`。

```sh
chimein approve k3j2x9 p0q8w7
chimein reject k3j2x9
chimein approve --all
chimein reject --all --yes
```

### delete (別名: rm)

永久刪除留言。被刪除留言的回覆會一併移除，回報的列數也包含它們。請你確認之前，會先顯示每則留言的作者和第一行。`--yes` 會略過確認。

```sh
chimein delete k3j2x9
chimein rm k3j2x9 p0q8w7 --yes
```

同時指定一則留言和它的某則回覆也沒問題: 該回覆會回報為已移除。

### review

逐一處理待審核的留言，最舊的在前。

```sh
chimein review
chimein review --page /blog/hello/
```

對每則留言輸入一個字母，再按 Enter:

| 按鍵 | 動作                                  |
| ---- | ------------------------------------- |
| `a`  | 核准                                  |
| `r`  | 拒絕                                  |
| `d`  | 永久刪除，連同它的回覆 (不會再次確認) |
| `s`  | 略過，維持待審核                      |
| `q`  | 離開                                  |

結束時會印出統計。回答從標準輸入讀取，所以可以用管線傳入，輸入結束時迴圈會正常停止:

```sh
printf 'a\na\ns\n' | chimein review
```

帶 `private` 標記的留言是只傳給你的。核准它只是把它移出佇列: 它永遠不會公開。

### stats

顯示待審核、已核准、已拒絕和私密的留言數，以及頁面數。

```sh
chimein stats
chimein stats --json
```

### config

以縮排的 JSON 印出 Worker 目前使用的設定。加上 `--json` 會印出完整的伺服器回應，包含外層的 `config`。

```sh
chimein config
chimein config --json
```

### export

下載公開的匯出資料，並把伺服器送來的 JSON 原封不動地寫出。它只需要端點，不需要 token，所以可以放心在建置流程裡執行。

```sh
chimein export -o data/chimein.json
chimein export --html --locale zh-CN --theme thread > comments.json
```

| 旗標        | 說明                                                            |
| ----------- | --------------------------------------------------------------- |
| `--html`    | 包含每個頁面由伺服器渲染的 HTML                                 |
| `--locale`  | 渲染 HTML 所用的語系標籤                                        |
| `--theme`   | 在渲染的 HTML 裡使用這個主題 (版面) (參見[外觀](appearance.md)) |
| `--palette` | 在渲染的 HTML 裡固定使用這個色調 (顏色)                         |
| `-o`        | 寫入這個檔案，而不是標準輸出                                    |

Hugo 網站請在建置前把匯出資料寫進 data 目錄:

```sh
CHIMEIN_ENDPOINT=https://comments.example.com chimein export --html -o data/chimein.json
hugo
```

下載失敗時，既有的輸出檔不會被更動。指令也接受 `--token`，讓指令碼可以把同一組旗標傳給每個指令，但它絕不會被送出。

### version 和 help

```sh
chimein version
chimein help
chimein help review
```

## JSON 輸出

`--json` 會印出伺服器的回應本文，除了加上縮排之外不做任何更動，所以較新的伺服器新增的欄位不會遺失。時間戳記是 Unix epoch 毫秒。

```sh
chimein list --json | jq -r '.comments[].id'
```

## 結束狀態碼

| 狀態碼 | 說明                                       |
| ------ | ------------------------------------------ |
| 0      | 成功                                       |
| 1      | 伺服器回報錯誤、請求失敗，或確認被拒絕     |
| 2      | 用法錯誤: 未知的指令或旗標，引數缺少或無效 |

伺服器錯誤會顯示為 `message (code)`，例如 `Invalid admin token (unauthorized)`。指令收到多個 ID 時，遇到失敗仍會繼續，最後以狀態碼 1 結束。

## 開發

```sh
cd cli
gofmt -l .
go vet ./...
go test ./...
```

測試會對一個用 `net/http/httptest` 建立、跑在同一個行程裡的假 Worker 執行每個指令。

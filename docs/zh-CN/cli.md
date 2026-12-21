# chimein CLI

[English](../../cli/README.md) | **简体中文** | [繁體中文](../zh-TW/cli.md) | [日本語](../ja/cli.md)

`chimein` 是 chimein 评论系统的管理命令行工具。它与 Cloudflare Worker 后端通信，用来审核评论、查看服务端状态，以及为静态站点构建导出评论。

它是单个静态二进制文件，除 Go 标准库外没有任何依赖。

## 安装

```sh
go install github.com/BlackHole1/chimein/cli/cmd/chimein@latest
```

需要 Go 1.27 或更新版本。也可以从检出的源码构建:

```sh
cd cli
go build -o chimein ./cmd/chimein
```

## 配置

每个命令都需要 Worker 的基础 URL (即 endpoint)。除 `export` 外，每个命令还需要管理 token。这 2 个值各自独立查找，顺序如下:

1. 选项 `--endpoint` 和 `--token`
2. 环境变量 `CHIMEIN_ENDPOINT` 和 `CHIMEIN_TOKEN`
3. 配置文件

设置了 `XDG_CONFIG_HOME` 时，配置文件是 `$XDG_CONFIG_HOME/chimein/config.json`，否则是系统用户配置目录下的 `chimein/config.json` (Linux 上是 `~/.config`，macOS 上是 `~/Library/Application Support`，Windows 上是 `%AppData%`):

```json
{
  "endpoint": "https://comments.example.com",
  "token": "your-admin-token"
}
```

`chimein login` 会替你写好这个文件，文件权限为 0600，所在目录权限为 0700。

endpoint 必须以 `http://` 或 `https://` 开头。末尾的斜杠会被忽略，`https://example.com/comments` 这样的路径前缀会保留。

这些选项可以放在命令名之前，也可以放在它之后的任意位置:

```sh
chimein --endpoint https://staging.example.com stats
chimein stats --endpoint https://staging.example.com
```

只有在标准输出是终端且没有设置 `NO_COLOR` 环境变量时才会使用颜色。

## 命令

运行 `chimein help` 查看命令列表，运行 `chimein help <command>` (或 `chimein <command> --help`) 查看某个命令的选项和示例。选项可以放在评论 ID 之前或之后。如果某个 ID 以 `-` 开头，把它放在 `--` 之后，例如 `chimein show -- -x9Kq`。

### login

把 endpoint 和 token 保存到配置文件，然后向服务端验证。

```sh
chimein login --endpoint https://comments.example.com
```

不带 `--token` 时，token 从标准输入读取，这样它不会留在 shell 历史里。输入时 token 会回显，所以从文件读入是更好的选择:

```sh
chimein login --endpoint https://comments.example.com < token.txt
```

文件在验证之前就已写入。如果验证失败，命令会给出提示并以状态码 1 退出；再运行一次 `login` 即可替换已保存的值。

### list (别名: ls)

列出评论，最新的在前。默认状态是 `pending`。

```sh
chimein list
chimein ls --status all --page /blog/hello/ --limit 20 --offset 20
chimein list --status approved --json
```

| 选项        | 含义                                              |
| ----------- | ------------------------------------------------- |
| `--status`  | `pending` (默认)、`approved`、`rejected` 或 `all` |
| `--page`    | 只列出这个页面 key 下的评论                       |
| `--private` | 只列出只发给你的私密评论                          |
| `--limit`   | 1 到 200；服务端默认值是 50                       |
| `--offset`  | 跳过这么多条评论                                  |
| `--full`    | 不截断超过约 600 个字符的正文                     |
| `--json`    | 把服务端响应以 JSON 打印出来                      |

输出示例:

```
pending   k3j2x9  2h ago (2026-12-21 10:00)
/blog/hello/  Ann <ann@example.com>  3 likes  reply (depth 1)
    Thanks for writing this up, it helped a lot.

1 of 12 pending
```

正文在大约 80 列处换行；长 URL 会保持在一行，方便复制。评论内容由访客写入，所以其中的控制字符会打印成 `\u001b` 这样的可见转义，而不是直接发给你的终端。

只发给你的评论会在第二行带上 `private`，`--private` 只列出这类评论。不论状态如何，这类评论都不会公开。作者删除了自己的评论而它还有回复时，这条评论会不带正文列出，显示为 `(deleted by its author, kept for its replies)`。

### show

显示一条评论的全部字段。

```sh
chimein show k3j2x9
chimein show k3j2x9 --json
```

### approve 和 reject

接受 1 个或多个评论 ID，或者用 `--all` 处理所有待审核的评论。使用 `--all` 时会先收集待审核的评论，然后请你确认，除非带了 `--yes`。

```sh
chimein approve k3j2x9 p0q8w7
chimein reject k3j2x9
chimein approve --all
chimein reject --all --yes
```

### delete (别名: rm)

永久删除评论。被删评论的回复会一并删除，报告的行数也包含它们。请你确认之前，会先显示每条评论的作者和首行；`--yes` 跳过确认。

```sh
chimein delete k3j2x9
chimein rm k3j2x9 p0q8w7 --yes
```

同时指定一条评论和它的某条回复也没问题: 该回复会报告为已删除。

### review

逐条过一遍待审核的评论，最早的在前。

```sh
chimein review
chimein review --page /blog/hello/
```

对每条评论，输入一个字母并按 Enter:

| 按键 | 操作                                  |
| ---- | ------------------------------------- |
| `a`  | 通过                                  |
| `r`  | 拒绝                                  |
| `d`  | 永久删除，连同它的回复 (不会再次确认) |
| `s`  | 跳过，保持待审核                      |
| `q`  | 退出                                  |

结束时会打印统计。回答从标准输入读取，所以可以用管道传入，输入结束时循环会正常停止:

```sh
printf 'a\na\ns\n' | chimein review
```

带 `private` 标记的评论是只发给你的。通过它只是把它移出队列: 它永远不会公开。

### stats

显示待审核、已通过、已拒绝和私密的评论数，以及页面数。

```sh
chimein stats
chimein stats --json
```

### config

把 Worker 当前使用的配置以带缩进的 JSON 打印出来。带 `--json` 时打印完整的服务端响应，包括外层的 `config`。

```sh
chimein config
chimein config --json
```

### export

下载公开的导出数据，并把服务端发来的 JSON 原样写出。它只需要 endpoint，不需要 token，所以可以放心地在构建流水线里运行。

```sh
chimein export -o data/chimein.json
chimein export --html --locale zh-CN --theme thread > comments.json
```

| 选项        | 含义                                                      |
| ----------- | --------------------------------------------------------- |
| `--html`    | 包含服务端为每个页面渲染好的 HTML                         |
| `--locale`  | 渲染 HTML 所用的语言标签                                  |
| `--theme`   | 渲染 HTML 时使用这个主题 (布局) (见[外观](appearance.md)) |
| `--palette` | 渲染 HTML 时固定使用这个色调 (颜色)                       |
| `-o`        | 写入这个文件，而不是标准输出                              |

对于 Hugo 站点，在构建前把导出写进 data 目录:

```sh
CHIMEIN_ENDPOINT=https://comments.example.com chimein export --html -o data/chimein.json
hugo
```

下载失败时，已有的输出文件不会被改动。这个命令也接受 `--token`，这样脚本可以给每个命令传同样的选项，但它不会被发送。

### version 和 help

```sh
chimein version
chimein help
chimein help review
```

## JSON 输出

`--json` 打印服务端的响应体，只加缩进，其余不变，所以新版服务端增加的字段不会丢失。时间戳是 Unix 纪元毫秒数。

```sh
chimein list --json | jq -r '.comments[].id'
```

## 退出状态码

| 状态码 | 含义                                           |
| ------ | ---------------------------------------------- |
| 0      | 成功                                           |
| 1      | 服务端报告了错误、请求失败，或者确认被拒绝     |
| 2      | 用法错误: 未知的命令或选项，缺少参数或参数无效 |

服务端错误显示为 `message (code)` 的形式，例如 `Invalid admin token (unauthorized)`。一个命令带多个 ID 时，某个失败后会继续处理，最后以状态码 1 退出。

## 开发

```sh
cd cli
gofmt -l .
go vet ./...
go test ./...
```

测试会让每个命令对着一个用 `net/http/httptest` 搭建的进程内假 Worker 运行。

# chimein CLI

**English** | [简体中文](../docs/zh-CN/cli.md) | [繁體中文](../docs/zh-TW/cli.md) | [日本語](../docs/ja/cli.md)

`chimein` is the admin command line tool for the chimein comment system. It
talks to the Cloudflare Worker backend to moderate comments, inspect the
server and export comments for static site builds.

It is a single static binary with no dependencies outside the Go standard
library.

## Install

```sh
go install github.com/BlackHole1/chimein/cli/cmd/chimein@latest
```

Go 1.27 or newer is required. To build from a checkout instead:

```sh
cd cli
go build -o chimein ./cmd/chimein
```

## Configuration

Every command needs the base URL of your Worker (the endpoint). Every command
except `export` also needs the admin token. Each of the two values is looked
up on its own, in this order:

1. the flags `--endpoint` and `--token`
2. the environment variables `CHIMEIN_ENDPOINT` and `CHIMEIN_TOKEN`
3. the config file

The config file is `$XDG_CONFIG_HOME/chimein/config.json` when
`XDG_CONFIG_HOME` is set, otherwise `chimein/config.json` inside the user
config directory of your system (`~/.config` on Linux,
`~/Library/Application Support` on macOS, `%AppData%` on Windows):

```json
{
  "endpoint": "https://comments.example.com",
  "token": "your-admin-token"
}
```

`chimein login` writes this file for you with mode 0600 in a 0700 directory.

The endpoint must start with `http://` or `https://`. A trailing slash is
ignored, and a path prefix such as `https://example.com/comments` is kept.

The flags can be given before the command name or anywhere after it:

```sh
chimein --endpoint https://staging.example.com stats
chimein stats --endpoint https://staging.example.com
```

Colors are used only when standard output is a terminal and the `NO_COLOR`
environment variable is not set.

## Commands

Run `chimein help` for the list and `chimein help <command>` (or
`chimein <command> --help`) for the flags and examples of one command. Flags
may be placed before or after the comment IDs. If an ID starts with `-`, put
it after `--`, for example `chimein show -- -x9Kq`.

### login

Saves the endpoint and token to the config file, then verifies them against
the server.

```sh
chimein login --endpoint https://comments.example.com
```

Without `--token` the token is read from standard input, which keeps it out
of your shell history. The token is echoed while you type it, so reading it from
a file is the better choice:

```sh
chimein login --endpoint https://comments.example.com < token.txt
```

The file is written before the check runs. If the check fails, the command
says so and exits with status 1; run `login` again to replace the saved
values.

### list (alias: ls)

Lists comments, newest first. The default status is `pending`.

```sh
chimein list
chimein ls --status all --page /blog/hello/ --limit 20 --offset 20
chimein list --status approved --json
```

| Flag | Meaning |
| --- | --- |
| `--status` | `pending` (default), `approved`, `rejected` or `all` |
| `--page` | only comments of this page key |
| `--private` | only comments sent to you alone |
| `--limit` | 1 to 200; the server default is 50 |
| `--offset` | skip this many comments |
| `--full` | do not cut bodies longer than about 600 characters |
| `--json` | print the server response as JSON |

Sample output:

```
pending   k3j2x9  2h ago (2026-12-21 10:00)
/blog/hello/  Ann <ann@example.com>  3 likes  reply (depth 1)
    Thanks for writing this up, it helped a lot.

1 of 12 pending
```

Bodies are wrapped at about 80 columns; a long URL is kept on one line so it
can still be copied. Comment text is written by visitors, so control
characters in it are printed as visible escapes such as `\u001b` instead of
being sent to your terminal.

A comment that was sent to you alone has `private` on its second line, and
`--private` lists only those. Such a comment is never published, whatever its
status. A comment its author deleted while it had replies is listed without
text, as `(deleted by its author, kept for its replies)`.

### show

Shows every field of one comment.

```sh
chimein show k3j2x9
chimein show k3j2x9 --json
```

### approve and reject

Take one or more comment IDs, or `--all` for every pending comment. With
`--all` the pending comments are collected first, then you are asked to
confirm unless `--yes` is given.

```sh
chimein approve k3j2x9 p0q8w7
chimein reject k3j2x9
chimein approve --all
chimein reject --all --yes
```

### delete (alias: rm)

Permanently deletes comments. Replies to a deleted comment are removed with
it, and the reported row count includes them. The author and first line of
each comment are shown before you are asked to confirm; `--yes` skips the
question.

```sh
chimein delete k3j2x9
chimein rm k3j2x9 p0q8w7 --yes
```

Naming a comment together with one of its replies is fine: the reply is
reported as already removed.

### review

Walks through the pending comments one by one, oldest first.

```sh
chimein review
chimein review --page /blog/hello/
```

For each comment, type a letter and press Enter:

| Key | Action |
| --- | --- |
| `a` | approve |
| `r` | reject |
| `d` | delete permanently, together with its replies (no second question) |
| `s` | skip, leaving it pending |
| `q` | quit |

A tally is printed at the end. Answers are read from standard input, so they
can be piped in, and the loop stops cleanly at the end of input:

```sh
printf 'a\na\ns\n' | chimein review
```

A comment marked `private` was sent to you alone. Approving it takes it out
of the queue and nothing more: it is never published.

### stats

Shows the number of pending, approved, rejected and private comments and the
number of pages.

```sh
chimein stats
chimein stats --json
```

### config

Prints the configuration the Worker is running with as indented JSON. With
`--json` the complete server response is printed, including its `config`
wrapper.

```sh
chimein config
chimein config --json
```

### export

Downloads the public export and writes the JSON exactly as the server sent
it. This needs only the endpoint, not the token, so it is safe to run in a
build pipeline.

```sh
chimein export -o data/chimein.json
chimein export --html --locale zh-CN --theme thread > comments.json
```

| Flag | Meaning |
| --- | --- |
| `--html` | include server-rendered HTML for each page |
| `--locale` | locale tag for the rendered HTML |
| `--theme` | use this theme (layout) in the rendered HTML (see [Appearance](../docs/appearance.md)) |
| `--palette` | pin this palette (colors) in the rendered HTML |
| `-o` | write to this file instead of standard output |

For a Hugo site, write the export into the data directory before building:

```sh
CHIMEIN_ENDPOINT=https://comments.example.com chimein export --html -o data/chimein.json
hugo
```

When the download fails, an existing output file is left untouched. `--token`
is accepted so that scripts can pass the same flags to every command, but it
is never sent.

### version and help

```sh
chimein version
chimein help
chimein help review
```

## JSON output

`--json` prints the response body of the server, indented and otherwise
unchanged, so fields added by newer servers are not lost. Timestamps are Unix
epoch milliseconds.

```sh
chimein list --json | jq -r '.comments[].id'
```

## Exit status

| Status | Meaning |
| --- | --- |
| 0 | success |
| 1 | the server reported an error, a request failed, or a confirmation was declined |
| 2 | wrong usage: unknown command or flag, missing or invalid argument |

Server errors are shown as `message (code)`, for example
`Invalid admin token (unauthorized)`. When a command is given several IDs it
keeps going after a failure and exits with status 1 at the end.

## Development

```sh
cd cli
gofmt -l .
go vet ./...
go test ./...
```

The tests run every command against an in-process fake Worker built with
`net/http/httptest`.

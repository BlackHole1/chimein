package cli

import (
	"context"
	"flag"
	"fmt"

	"github.com/BlackHole1/chimein/cli/internal/api"
)

type listCmd struct {
	conn   connFlags
	status string
	page   string
	secret bool
	limit  int
	offset int
	json   bool
	full   bool
}

func (c *listCmd) info() cmdInfo {
	return cmdInfo{
		name:    "list",
		aliases: []string{"ls"},
		summary: "List comments, newest first",
		usage:   "list [--status STATUS] [--page KEY] [--private] [--limit N] [--offset N] [--full] [--json]",
		examples: []string{
			"chimein list",
			"chimein ls --status all --page /blog/hello/ --limit 20",
			"chimein ls --status all --private",
		},
	}
}

func (c *listCmd) register(fs *flag.FlagSet) {
	c.conn.register(fs)
	fs.StringVar(&c.status, "status", "pending", "show only this `status`: pending, approved, rejected or all")
	fs.StringVar(&c.page, "page", "", "show only comments of this page `key`, e.g. /blog/hello/")
	fs.BoolVar(&c.secret, "private", false, "show only comments sent to you alone (needs privateComments on the Worker)")
	fs.IntVar(&c.limit, "limit", 0, "return at most `n` comments, 1 to 200 (the server defaults to 50)")
	fs.IntVar(&c.offset, "offset", 0, "skip the first `n` comments")
	fs.BoolVar(&c.full, "full", false, "do not truncate long comment bodies")
	fs.BoolVar(&c.json, "json", false, "print the server response as JSON")
}

func (c *listCmd) run(ctx context.Context, a *App, fs *flag.FlagSet) error {
	if err := noArgs(fs); err != nil {
		return err
	}
	switch c.status {
	case "pending", "approved", "rejected", "all":
	default:
		return usagef("invalid --status %q: use pending, approved, rejected or all", c.status)
	}
	if isSet(fs, "limit") && (c.limit < 1 || c.limit > 200) {
		return usagef("invalid --limit %d: must be between 1 and 200", c.limit)
	}
	if c.offset < 0 {
		return usagef("invalid --offset %d: must not be negative", c.offset)
	}

	client, err := a.client(c.conn, true)
	if err != nil {
		return err
	}
	res, err := client.ListComments(ctx, api.ListParams{Status: c.status, Page: c.page, Private: c.secret, Limit: c.limit, Offset: c.offset})
	if err != nil {
		return err
	}
	if c.json {
		return a.printJSON(res.Raw)
	}

	label := c.status
	if c.status == "all" {
		label = "comments"
	}
	if len(res.Comments) == 0 && res.Total == 0 {
		if c.status == "all" {
			fmt.Fprintln(a.Stdout, "No comments.")
		} else {
			fmt.Fprintf(a.Stdout, "No %s comments.\n", c.status)
		}
		return nil
	}
	for _, comment := range res.Comments {
		a.writeComment(a.Stdout, comment, c.full)
		fmt.Fprintln(a.Stdout)
	}
	fmt.Fprintf(a.Stdout, "%d of %d %s\n", len(res.Comments), res.Total, label)
	return nil
}

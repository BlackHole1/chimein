package cli

import (
	"context"
	"flag"
	"fmt"

	"github.com/BlackHole1/chimein/cli/internal/api"
)

type moderateCmd struct {
	action string
	conn   connFlags
	all    bool
	yes    bool
}

func (c *moderateCmd) done() string {
	if c.action == "approve" {
		return "approved"
	}
	return "rejected"
}

func (c *moderateCmd) info() cmdInfo {
	summary := "Approve comments so they are shown on the site"
	if c.action == "reject" {
		summary = "Reject comments so they stay hidden"
	}
	return cmdInfo{
		name:    c.action,
		summary: summary,
		usage:   fmt.Sprintf("%s ID... | --all [--yes]", c.action),
		long: fmt.Sprintf(`Pass one or more comment IDs, or --all to %s every pending comment.
With --all the pending comments are counted first and a confirmation is asked
on standard error unless --yes is given.`, c.action),
		examples: []string{
			fmt.Sprintf("chimein %s k3j2x9 p0q8w7", c.action),
			fmt.Sprintf("chimein %s --all --yes", c.action),
		},
	}
}

func (c *moderateCmd) register(fs *flag.FlagSet) {
	c.conn.register(fs)
	fs.BoolVar(&c.all, "all", false, c.action+" every pending comment")
	fs.BoolVar(&c.yes, "yes", false, "do not ask for confirmation with --all")
}

func (c *moderateCmd) run(ctx context.Context, a *App, fs *flag.FlagSet) error {
	ids := fs.Args()
	switch {
	case c.all && len(ids) > 0:
		return usagef("pass either comment IDs or --all, not both")
	case !c.all && len(ids) == 0:
		return usagef("%s needs at least one comment ID, or --all", c.action)
	}
	client, err := a.client(c.conn, true)
	if err != nil {
		return err
	}

	if c.all {
		pending, err := fetchAllPending(ctx, client, "")
		if err != nil {
			return err
		}
		if len(pending) == 0 {
			fmt.Fprintln(a.Stdout, "No pending comments.")
			return nil
		}
		if !c.yes {
			question := fmt.Sprintf("%s all %s?", capitalize(c.action), plural(len(pending), "pending comment"))
			ok, err := a.confirm(question)
			if err != nil {
				return err
			}
			if !ok {
				return a.aborted()
			}
		}
		for _, comment := range pending {
			ids = append(ids, comment.ID)
		}
	}

	p := a.palette()
	succeeded, failed := 0, 0
	for _, id := range ids {
		var res *api.CommentResult
		if c.action == "approve" {
			res, err = client.Approve(ctx, id)
		} else {
			res, err = client.Reject(ctx, id)
		}
		if err != nil {
			// One bad ID should not stop the rest of the batch.
			failed++
			fmt.Fprintf(a.Stderr, "error: %s: %v\n", clean(id), err)
			continue
		}
		succeeded++
		comment := res.Comment
		fmt.Fprintf(a.Stdout, "%s %s  %s\n",
			p.status(c.done(), c.done()), clean(id), p.dim(author(comment)+" on "+clean(comment.Page)))
	}
	if len(ids) > 1 {
		fmt.Fprintf(a.Stdout, "%s %s", capitalize(c.done()), plural(succeeded, "comment"))
		if failed > 0 {
			fmt.Fprintf(a.Stdout, ", %d failed", failed)
		}
		fmt.Fprintln(a.Stdout)
	}
	if failed > 0 {
		return errReported
	}
	return nil
}

// fetchAllPending pages through every pending comment, newest first.
//
// Callers collect the whole set before changing anything: moderating while
// paging by offset shrinks the pending list under the cursor and would skip
// comments. Comments that arrive during paging shift the window the other
// way and show up twice, hence the de-duplication.
func fetchAllPending(ctx context.Context, client *api.Client, page string) ([]api.Comment, error) {
	const pageSize = 200
	var all []api.Comment
	seen := make(map[string]bool)
	offset := 0
	for {
		res, err := client.ListComments(ctx, api.ListParams{Status: "pending", Page: page, Limit: pageSize, Offset: offset})
		if err != nil {
			return nil, err
		}
		added := 0
		for _, comment := range res.Comments {
			if !seen[comment.ID] {
				seen[comment.ID] = true
				all = append(all, comment)
				added++
			}
		}
		offset += len(res.Comments)
		// Stopping when a page adds nothing guards against a server that
		// ignores the offset and would otherwise be polled forever.
		if added == 0 || offset >= res.Total {
			return all, nil
		}
	}
}

func capitalize(s string) string {
	if s == "" {
		return s
	}
	return string(s[0]-'a'+'A') + s[1:]
}

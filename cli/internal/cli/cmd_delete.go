package cli

import (
	"context"
	"flag"
	"fmt"
)

type deleteCmd struct {
	conn connFlags
	yes  bool
}

func (c *deleteCmd) info() cmdInfo {
	return cmdInfo{
		name:    "delete",
		aliases: []string{"rm"},
		summary: "Permanently delete comments and their replies",
		usage:   "delete ID... [--yes]",
		long: `Deleting cannot be undone, and replies to a deleted comment are removed with
it. The comments are shown and a confirmation is asked on standard error
unless --yes is given.`,
		examples: []string{
			"chimein delete k3j2x9",
			"chimein rm k3j2x9 p0q8w7 --yes",
		},
	}
}

func (c *deleteCmd) register(fs *flag.FlagSet) {
	c.conn.register(fs)
	fs.BoolVar(&c.yes, "yes", false, "delete without asking for confirmation")
}

func (c *deleteCmd) run(ctx context.Context, a *App, fs *flag.FlagSet) error {
	ids := fs.Args()
	if len(ids) == 0 {
		return usagef("delete needs at least one comment ID")
	}
	client, err := a.client(c.conn, true)
	if err != nil {
		return err
	}

	failed := 0
	if !c.yes {
		var found []string
		var previews []string
		for _, id := range ids {
			res, err := client.GetComment(ctx, id)
			if err != nil {
				failed++
				fmt.Fprintf(a.Stderr, "error: %s: %v\n", clean(id), err)
				continue
			}
			found = append(found, id)
			previews = append(previews, fmt.Sprintf("  %s  %s: %s", clean(id), author(res.Comment), firstLine(res.Comment.Body)))
		}
		if len(found) == 0 {
			return errReported
		}
		fmt.Fprintf(a.Stderr, "About to permanently delete %s (replies are removed too):\n", plural(len(found), "comment"))
		for _, line := range previews {
			fmt.Fprintln(a.Stderr, line)
		}
		ok, err := a.confirm("Delete?")
		if err != nil {
			return err
		}
		if !ok {
			return a.aborted()
		}
		ids = found
	}

	p := a.palette()
	rows := 0
	// A 404 is harmless when the comment is known to have existed: either the
	// preview just fetched it, or an earlier delete in this batch took replies
	// with it and this ID may have been one of them. With --yes and no such
	// delete, a 404 is more likely a mistyped ID and stays an error.
	knownToExist := !c.yes
	for _, id := range ids {
		n, err := client.Delete(ctx, id)
		if knownToExist && isNotFound(err) {
			fmt.Fprintf(a.Stdout, "%s %s  %s\n", p.dim("gone"), clean(id), p.dim("already removed"))
			continue
		}
		if err != nil {
			failed++
			fmt.Fprintf(a.Stderr, "error: %s: %v\n", clean(id), err)
			continue
		}
		rows += n
		if n > 1 {
			knownToExist = true
		}
		fmt.Fprintf(a.Stdout, "%s %s  %s\n", p.red("deleted"), clean(id), p.dim(removedRows(n)))
	}
	if len(ids) > 1 {
		fmt.Fprintf(a.Stdout, "Removed %s in total, replies included\n", plural(rows, "row"))
	}
	if failed > 0 {
		return errReported
	}
	return nil
}

func removedRows(n int) string {
	if n > 1 {
		return fmt.Sprintf("%d rows removed, replies included", n)
	}
	return plural(n, "row") + " removed"
}

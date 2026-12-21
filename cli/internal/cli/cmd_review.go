package cli

import (
	"cmp"
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strings"

	"github.com/BlackHole1/chimein/cli/internal/api"
)

const reviewPrompt = "[a]pprove  [r]eject  [d]elete  [s]kip  [q]uit > "

type reviewCmd struct {
	conn connFlags
	page string
}

func (c *reviewCmd) info() cmdInfo {
	return cmdInfo{
		name:    "review",
		summary: "Moderate pending comments one by one",
		usage:   "review [--page KEY]",
		long: `Walks through the pending comments, oldest first. For each one, type a letter
and press Enter: a to approve, r to reject, d to delete it permanently (with
its replies), s to skip, q to quit. Answers are read from standard input, so
they can also be piped in. The loop ends at the last comment or at end of input.

A comment marked private was sent to you alone. Approving it takes it out of
the queue and nothing more: it is never published.`,
		examples: []string{
			"chimein review",
			"chimein review --page /blog/hello/",
		},
	}
}

func (c *reviewCmd) register(fs *flag.FlagSet) {
	c.conn.register(fs)
	fs.StringVar(&c.page, "page", "", "review only comments of this page `key`")
}

type reviewTally struct {
	approved, rejected, deleted, skipped, gone, failed int
}

func (c *reviewCmd) run(ctx context.Context, a *App, fs *flag.FlagSet) error {
	if err := noArgs(fs); err != nil {
		return err
	}
	client, err := a.client(c.conn, true)
	if err != nil {
		return err
	}
	pending, err := fetchAllPending(ctx, client, c.page)
	if err != nil {
		return err
	}
	if len(pending) == 0 {
		fmt.Fprintln(a.Stdout, "No pending comments.")
		return nil
	}
	// The API only lists newest first.
	slices.Reverse(pending)
	slices.SortStableFunc(pending, func(x, y api.Comment) int { return cmp.Compare(x.CreatedAt, y.CreatedAt) })

	p := a.palette()
	var tally reviewTally
	reviewed := 0
loop:
	for i, comment := range pending {
		fmt.Fprintln(a.Stdout, p.dim(fmt.Sprintf("[%d/%d]", i+1, len(pending))))
		a.writeComment(a.Stdout, comment, true)

		for {
			fmt.Fprint(a.Stderr, reviewPrompt)
			line, err := a.readLine()
			if err == io.EOF {
				fmt.Fprintln(a.Stderr)
				break loop
			}
			if err != nil {
				return err
			}
			var result string
			switch strings.ToLower(strings.TrimSpace(line)) {
			case "a", "approve":
				_, err = client.Approve(ctx, comment.ID)
				result = p.green("approved")
				if comment.Private {
					result += " " + p.dim("(stays private)")
				}
				c.count(&tally.approved, &tally, err)
			case "r", "reject":
				_, err = client.Reject(ctx, comment.ID)
				result = p.red("rejected")
				c.count(&tally.rejected, &tally, err)
			case "d", "delete":
				var rows int
				rows, err = client.Delete(ctx, comment.ID)
				result = p.red("deleted") + " " + p.dim("("+removedRows(rows)+")")
				c.count(&tally.deleted, &tally, err)
			case "s", "skip":
				result = p.dim("skipped")
				tally.skipped++
			case "q", "quit":
				break loop
			default:
				fmt.Fprintln(a.Stderr, "Please answer a, r, d, s or q.")
				continue
			}
			switch {
			case isNotFound(err):
				// Deleting a comment earlier in the session removes its
				// replies, which may still be queued here.
				fmt.Fprintln(a.Stdout, p.dim("no longer exists, skipped"))
			case err != nil:
				fmt.Fprintf(a.Stderr, "error: %s: %v\n", clean(comment.ID), err)
			default:
				fmt.Fprintln(a.Stdout, result)
			}
			break
		}
		reviewed++
		fmt.Fprintln(a.Stdout)
	}

	parts := []string{
		fmt.Sprintf("%d approved", tally.approved),
		fmt.Sprintf("%d rejected", tally.rejected),
		fmt.Sprintf("%d deleted", tally.deleted),
		fmt.Sprintf("%d skipped", tally.skipped),
	}
	if tally.gone > 0 {
		parts = append(parts, fmt.Sprintf("%d already gone", tally.gone))
	}
	if tally.failed > 0 {
		parts = append(parts, fmt.Sprintf("%d failed", tally.failed))
	}
	if left := len(pending) - reviewed; left > 0 {
		parts = append(parts, fmt.Sprintf("%d not reviewed", left))
	}
	fmt.Fprintf(a.Stdout, "Review finished: %s\n", strings.Join(parts, ", "))
	if tally.failed > 0 {
		return errReported
	}
	return nil
}

func (c *reviewCmd) count(success *int, tally *reviewTally, err error) {
	switch {
	case err == nil:
		*success++
	case isNotFound(err):
		tally.gone++
	default:
		tally.failed++
	}
}

func isNotFound(err error) bool {
	var apiErr *api.Error
	return errors.As(err, &apiErr) && apiErr.Status == http.StatusNotFound
}

package cli

import (
	"context"
	"flag"
	"fmt"
)

type showCmd struct {
	conn connFlags
	json bool
}

func (c *showCmd) info() cmdInfo {
	return cmdInfo{
		name:    "show",
		summary: "Show every detail of one comment",
		usage:   "show ID [--json]",
		examples: []string{
			"chimein show k3j2x9",
			"chimein show k3j2x9 --json",
		},
	}
}

func (c *showCmd) register(fs *flag.FlagSet) {
	c.conn.register(fs)
	fs.BoolVar(&c.json, "json", false, "print the server response as JSON")
}

func (c *showCmd) run(ctx context.Context, a *App, fs *flag.FlagSet) error {
	if fs.NArg() != 1 {
		return usagef("show takes exactly one comment ID")
	}
	client, err := a.client(c.conn, true)
	if err != nil {
		return err
	}
	res, err := client.GetComment(ctx, fs.Arg(0))
	if err != nil {
		return err
	}
	if c.json {
		return a.printJSON(res.Raw)
	}
	a.writeDetail(a.Stdout, res.Comment)
	return nil
}

type statsCmd struct {
	conn connFlags
	json bool
}

func (c *statsCmd) info() cmdInfo {
	return cmdInfo{
		name:     "stats",
		summary:  "Show comment counts by status",
		usage:    "stats [--json]",
		examples: []string{"chimein stats", "chimein stats --json"},
	}
}

func (c *statsCmd) register(fs *flag.FlagSet) {
	c.conn.register(fs)
	fs.BoolVar(&c.json, "json", false, "print the server response as JSON")
}

func (c *statsCmd) run(ctx context.Context, a *App, fs *flag.FlagSet) error {
	if err := noArgs(fs); err != nil {
		return err
	}
	client, err := a.client(c.conn, true)
	if err != nil {
		return err
	}
	stats, err := client.Stats(ctx)
	if err != nil {
		return err
	}
	if c.json {
		return a.printJSON(stats.Raw)
	}
	p := a.palette()
	fmt.Fprintf(a.Stdout, "%s %d\n", p.yellow("pending: "), stats.Pending)
	fmt.Fprintf(a.Stdout, "%s %d\n", p.green("approved:"), stats.Approved)
	fmt.Fprintf(a.Stdout, "%s %d\n", p.red("rejected:"), stats.Rejected)
	fmt.Fprintf(a.Stdout, "%s %d\n", "private: ", stats.Private)
	fmt.Fprintf(a.Stdout, "%s %d\n", "pages:   ", stats.Pages)
	return nil
}

type configCmd struct {
	conn connFlags
	json bool
}

func (c *configCmd) info() cmdInfo {
	return cmdInfo{
		name:    "config",
		summary: "Print the effective server configuration",
		usage:   "config [--json]",
		long: `Prints the configuration object the Worker is running with as indented JSON.
With --json the full server response is printed, including its "config" wrapper.`,
		examples: []string{"chimein config", "chimein config --json"},
	}
}

func (c *configCmd) register(fs *flag.FlagSet) {
	c.conn.register(fs)
	fs.BoolVar(&c.json, "json", false, "print the server response as JSON")
}

func (c *configCmd) run(ctx context.Context, a *App, fs *flag.FlagSet) error {
	if err := noArgs(fs); err != nil {
		return err
	}
	client, err := a.client(c.conn, true)
	if err != nil {
		return err
	}
	res, err := client.Config(ctx)
	if err != nil {
		return err
	}
	if c.json {
		return a.printJSON(res.Raw)
	}
	return a.printJSON(res.Config)
}

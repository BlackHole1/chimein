package cli

import (
	"context"
	"flag"
	"fmt"
	"os"

	"github.com/BlackHole1/chimein/cli/internal/api"
)

type exportCmd struct {
	conn    connFlags
	html    bool
	locale  string
	theme   string
	palette string
	output  string
}

func (c *exportCmd) info() cmdInfo {
	return cmdInfo{
		name:    "export",
		summary: "Download the public comment export for a static site build",
		usage:   "export [--html] [--locale TAG] [--theme NAME] [--palette NAME] [-o FILE]",
		long: `Fetches the public export and writes the JSON exactly as the server sent it,
to FILE or to standard output. Only the endpoint is needed, not the token.`,
		examples: []string{
			"chimein export -o data/chimein.json",
			"chimein export --html --locale zh-CN --theme thread > comments.json",
		},
	}
}

func (c *exportCmd) register(fs *flag.FlagSet) {
	c.conn.registerEndpoint(fs)
	// Wrappers that pass the same connection flags to every command should
	// not break on the one command that needs no token.
	fs.StringVar(&c.conn.token, "token", "", "ignored `token`, accepted so scripts can pass the same flags to every command")
	fs.BoolVar(&c.html, "html", false, "include server-rendered HTML for each page")
	fs.StringVar(&c.locale, "locale", "", "locale `tag` for the rendered HTML, e.g. zh-CN")
	fs.StringVar(&c.theme, "theme", "", "use the theme (layout) `name` in the rendered HTML")
	fs.StringVar(&c.palette, "palette", "", "pin the palette (colors) `name` in the rendered HTML")
	fs.StringVar(&c.output, "o", "", "write to `file` instead of standard output")
}

func (c *exportCmd) run(ctx context.Context, a *App, fs *flag.FlagSet) error {
	if err := noArgs(fs); err != nil {
		return err
	}
	client, err := a.client(c.conn, false)
	if err != nil {
		return err
	}
	data, err := client.Export(ctx, api.ExportParams{HTML: c.html, Locale: c.locale, Theme: c.theme, Palette: c.palette})
	if err != nil {
		return err
	}
	if c.output == "" || c.output == "-" {
		_, err := a.Stdout.Write(data)
		return err
	}
	// The file is only touched after a complete, valid download, so a failed
	// build step never truncates the data file of the previous build.
	if err := os.WriteFile(c.output, data, 0o644); err != nil {
		return err
	}
	fmt.Fprintf(a.Stderr, "Wrote %d bytes to %s\n", len(data), c.output)
	return nil
}

package cli

import (
	"context"
	"flag"
	"fmt"
	"io"
	"strings"
)

func writeUsage(w io.Writer) {
	fmt.Fprint(w, `chimein - admin CLI for the chimein comment system

Usage:
  chimein <command> [flags] [arguments]

Commands:
`)
	for _, build := range commands {
		info := build().info()
		summary := info.summary
		if len(info.aliases) > 0 {
			summary += " (alias: " + strings.Join(info.aliases, ", ") + ")"
		}
		fmt.Fprintf(w, "  %-9s %s\n", info.name, summary)
	}
	fmt.Fprint(w, `
Configuration:
  The endpoint and token are taken from the flags --endpoint and --token,
  then from CHIMEIN_ENDPOINT and CHIMEIN_TOKEN, then from the config file
  written by "chimein login".

Run "chimein help <command>" for the flags and examples of a command.
`)
}

func writeCommandHelp(w io.Writer, cmd command) {
	info := cmd.info()
	fmt.Fprintf(w, "%s\n\nUsage:\n  chimein %s\n", info.summary, info.usage)
	if len(info.aliases) > 0 {
		fmt.Fprintf(w, "\nAliases:\n  %s\n", strings.Join(info.aliases, ", "))
	}
	if info.long != "" {
		fmt.Fprintf(w, "\n%s\n", strings.TrimSpace(info.long))
	}

	type row struct{ left, right string }
	var rows []row
	newFlagSet(cmd).VisitAll(func(f *flag.Flag) {
		placeholder, usage := flag.UnquoteUsage(f)
		left := "--" + f.Name
		if len(f.Name) == 1 {
			left = "-" + f.Name
		}
		if placeholder != "" {
			left += " " + strings.ToUpper(placeholder)
		}
		if f.DefValue != "" && f.DefValue != "false" && f.DefValue != "0" {
			usage += fmt.Sprintf(" (default %s)", f.DefValue)
		}
		rows = append(rows, row{left, usage})
	})
	rows = append(rows, row{"-h, --help", "show this help"})
	width := 0
	for _, r := range rows {
		width = max(width, len(r.left))
	}
	fmt.Fprint(w, "\nFlags:\n")
	for _, r := range rows {
		fmt.Fprintf(w, "  %-*s  %s\n", width, r.left, r.right)
	}

	if len(info.examples) > 0 {
		fmt.Fprint(w, "\nExamples:\n")
		for _, example := range info.examples {
			fmt.Fprintf(w, "  %s\n", example)
		}
	}
}

type helpCmd struct{}

func (c *helpCmd) info() cmdInfo {
	return cmdInfo{
		name:     "help",
		summary:  "Show help for chimein or one of its commands",
		usage:    "help [command]",
		examples: []string{"chimein help", "chimein help review"},
	}
}

func (c *helpCmd) register(fs *flag.FlagSet) {}

func (c *helpCmd) run(ctx context.Context, a *App, fs *flag.FlagSet) error {
	switch fs.NArg() {
	case 0:
		writeUsage(a.Stdout)
		return nil
	case 1:
		cmd := findCommand(fs.Arg(0))
		if cmd == nil {
			return usagef("unknown command %q", fs.Arg(0))
		}
		writeCommandHelp(a.Stdout, cmd)
		return nil
	default:
		return usagef("help takes at most one command name")
	}
}

type versionCmd struct{}

func (c *versionCmd) info() cmdInfo {
	return cmdInfo{
		name:     "version",
		summary:  "Print the chimein CLI version",
		usage:    "version",
		examples: []string{"chimein version"},
	}
}

func (c *versionCmd) register(fs *flag.FlagSet) {}

func (c *versionCmd) run(ctx context.Context, a *App, fs *flag.FlagSet) error {
	if err := noArgs(fs); err != nil {
		return err
	}
	fmt.Fprintf(a.Stdout, "chimein %s\n", a.Version)
	return nil
}

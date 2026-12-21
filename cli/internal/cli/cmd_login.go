package cli

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"strings"

	"github.com/BlackHole1/chimein/cli/internal/api"
	"github.com/BlackHole1/chimein/cli/internal/config"
)

type loginCmd struct {
	conn connFlags
}

func (c *loginCmd) info() cmdInfo {
	return cmdInfo{
		name:    "login",
		summary: "Save the endpoint and admin token, then verify them",
		usage:   "login --endpoint URL [--token TOKEN]",
		long: `Writes the endpoint and token to the config file (mode 0600) and checks them
against the server. Without --token the token is read from standard input, which
keeps it out of the shell history and the process list.`,
		examples: []string{
			"chimein login --endpoint https://comments.example.com",
			"chimein login --endpoint https://comments.example.com < token.txt",
		},
	}
}

func (c *loginCmd) register(fs *flag.FlagSet) {
	fs.StringVar(&c.conn.endpoint, "endpoint", "", "Worker base `URL`, e.g. https://comments.example.com")
	fs.StringVar(&c.conn.token, "token", "", "admin `token` (read from standard input when omitted)")
}

func (c *loginCmd) run(ctx context.Context, a *App, fs *flag.FlagSet) error {
	if err := noArgs(fs); err != nil {
		return err
	}
	rawEndpoint := firstNonEmpty(c.conn.endpoint, a.globalEndpoint, strings.TrimSpace(a.Getenv(config.EnvEndpoint)))
	if rawEndpoint == "" {
		return usagef("login requires --endpoint")
	}
	endpoint, err := config.NormalizeEndpoint(rawEndpoint)
	if err != nil {
		return usagef("%v", err)
	}

	token := strings.TrimSpace(firstNonEmpty(c.conn.token, a.globalToken))
	if token == "" {
		fmt.Fprint(a.Stderr, "Admin token: ")
		line, err := a.readLine()
		if err != nil && err != io.EOF {
			return fmt.Errorf("read token: %w", err)
		}
		token = strings.TrimSpace(line)
	}
	if token == "" {
		return errors.New("no token provided")
	}

	path, err := a.source().Path()
	if err != nil {
		return err
	}
	if err := config.Save(path, config.Config{Endpoint: endpoint, Token: token}); err != nil {
		return err
	}
	fmt.Fprintf(a.Stdout, "Saved configuration to %s\n", path)

	stats, err := api.New(endpoint, token, a.Version).Stats(ctx)
	if err != nil {
		return fmt.Errorf("the configuration was saved, but verifying it against %s failed: %w", endpoint, err)
	}
	fmt.Fprintf(a.Stdout, "Logged in to %s (%d pending, %d approved, %d rejected)\n",
		endpoint, stats.Pending, stats.Approved, stats.Rejected)
	return nil
}

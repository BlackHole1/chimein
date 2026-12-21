// Package cli implements the chimein command line interface.
package cli

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"
	"time"

	"github.com/BlackHole1/chimein/cli/internal/api"
	"github.com/BlackHole1/chimein/cli/internal/config"
)

const (
	exitOK    = 0
	exitError = 1
	exitUsage = 2
)

// App carries everything a command touches in the outside world, so tests can
// replace all of it.
type App struct {
	Stdin         io.Reader
	Stdout        io.Writer
	Stderr        io.Writer
	Getenv        func(string) string
	UserConfigDir func() (string, error)
	Now           func() time.Time
	Loc           *time.Location
	Color         bool
	Version       string

	in             *bufio.Reader
	globalEndpoint string
	globalToken    string
}

func NewApp(version string) *App {
	return &App{
		Stdin:         os.Stdin,
		Stdout:        os.Stdout,
		Stderr:        os.Stderr,
		Getenv:        os.Getenv,
		UserConfigDir: os.UserConfigDir,
		Now:           time.Now,
		Loc:           time.Local,
		Color:         colorEnabled(os.Stdout, os.LookupEnv),
		Version:       version,
	}
}

func colorEnabled(out *os.File, lookupEnv func(string) (string, bool)) bool {
	if _, set := lookupEnv("NO_COLOR"); set {
		return false
	}
	info, err := out.Stat()
	return err == nil && info.Mode()&os.ModeCharDevice != 0
}

// usageError marks a mistake in how the command was invoked (exit code 2).
type usageError struct{ msg string }

func (e *usageError) Error() string { return e.msg }

func usagef(format string, args ...any) error {
	return &usageError{msg: fmt.Sprintf(format, args...)}
}

// errReported means the failure was already explained on stderr.
var errReported = errors.New("reported")

type cmdInfo struct {
	name     string
	aliases  []string
	summary  string
	usage    string
	long     string
	examples []string
}

type command interface {
	info() cmdInfo
	register(fs *flag.FlagSet)
	run(ctx context.Context, a *App, fs *flag.FlagSet) error
}

// A fresh command value per invocation keeps flag state from leaking between
// runs (and between tests).
var commands = []func() command{
	func() command { return &loginCmd{} },
	func() command { return &listCmd{} },
	func() command { return &showCmd{} },
	func() command { return &moderateCmd{action: "approve"} },
	func() command { return &moderateCmd{action: "reject"} },
	func() command { return &deleteCmd{} },
	func() command { return &reviewCmd{} },
	func() command { return &statsCmd{} },
	func() command { return &configCmd{} },
	func() command { return &exportCmd{} },
	func() command { return &versionCmd{} },
	func() command { return &helpCmd{} },
}

func findCommand(name string) command {
	for _, build := range commands {
		cmd := build()
		info := cmd.info()
		if info.name == name {
			return cmd
		}
		for _, alias := range info.aliases {
			if alias == name {
				return cmd
			}
		}
	}
	return nil
}

func (a *App) Run(ctx context.Context, args []string) int {
	// One shared reader: a new bufio.Reader per prompt would swallow input
	// buffered for the prompts that follow when stdin is a pipe.
	a.in = bufio.NewReader(a.Stdin)
	a.globalEndpoint, a.globalToken = "", ""

	args, err := a.parseGlobalFlags(args)
	if err != nil {
		fmt.Fprintf(a.Stderr, "error: %v\n\n", err)
		writeUsage(a.Stderr)
		return exitUsage
	}
	if len(args) == 0 {
		writeUsage(a.Stdout)
		return exitOK
	}

	name := args[0]
	cmd := findCommand(name)
	if cmd == nil {
		fmt.Fprintf(a.Stderr, "error: unknown command %q\n\n", name)
		writeUsage(a.Stderr)
		return exitUsage
	}

	fs := newFlagSet(cmd)
	if err := fs.Parse(reorderArgs(fs, args[1:])); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			writeCommandHelp(a.Stdout, cmd)
			return exitOK
		}
		return a.fail(cmd, &usageError{msg: err.Error()})
	}
	if err := cmd.run(ctx, a, fs); err != nil {
		return a.fail(cmd, err)
	}
	return exitOK
}

func (a *App) fail(cmd command, err error) int {
	var usage *usageError
	switch {
	case errors.Is(err, errReported):
		return exitError
	case errors.As(err, &usage):
		info := cmd.info()
		fmt.Fprintf(a.Stderr, "error: %v\n\nUsage:\n  chimein %s\n\nRun \"chimein help %s\" for details.\n", err, info.usage, info.name)
		return exitUsage
	default:
		fmt.Fprintf(a.Stderr, "error: %v\n", err)
		return exitError
	}
}

// parseGlobalFlags consumes flags given before the command name, so that
// "chimein --endpoint URL list" works like "chimein list --endpoint URL".
func (a *App) parseGlobalFlags(args []string) ([]string, error) {
	for len(args) > 0 && len(args[0]) > 1 && args[0][0] == '-' {
		name, value, hasValue := strings.Cut(strings.TrimPrefix(strings.TrimPrefix(args[0], "-"), "-"), "=")
		switch name {
		case "h", "help":
			return []string{"help"}, nil
		case "version":
			return []string{"version"}, nil
		case "endpoint", "token":
			if !hasValue {
				if len(args) < 2 {
					return nil, fmt.Errorf("flag needs an argument: --%s", name)
				}
				value = args[1]
				args = args[1:]
			}
			if name == "endpoint" {
				a.globalEndpoint = value
			} else {
				a.globalToken = value
			}
		default:
			return nil, fmt.Errorf("unknown flag %s", args[0])
		}
		args = args[1:]
	}
	return args, nil
}

func newFlagSet(cmd command) *flag.FlagSet {
	fs := flag.NewFlagSet(cmd.info().name, flag.ContinueOnError)
	// Errors and help are rendered by Run, in one consistent format.
	fs.SetOutput(io.Discard)
	fs.Usage = func() {}
	cmd.register(fs)
	return fs
}

func isSet(fs *flag.FlagSet, name string) bool {
	set := false
	fs.Visit(func(f *flag.Flag) {
		if f.Name == name {
			set = true
		}
	})
	return set
}

func noArgs(fs *flag.FlagSet) error {
	if fs.NArg() > 0 {
		return usagef("unexpected argument %q", fs.Arg(0))
	}
	return nil
}

type connFlags struct {
	endpoint string
	token    string
}

func (c *connFlags) register(fs *flag.FlagSet) {
	c.registerEndpoint(fs)
	fs.StringVar(&c.token, "token", "", "admin `token` (overrides CHIMEIN_TOKEN and the config file)")
}

func (c *connFlags) registerEndpoint(fs *flag.FlagSet) {
	fs.StringVar(&c.endpoint, "endpoint", "", "Worker base `URL` (overrides CHIMEIN_ENDPOINT and the config file)")
}

func (a *App) source() config.Source {
	return config.Source{Getenv: a.Getenv, UserConfigDir: a.UserConfigDir}
}

func (a *App) client(c connFlags, needToken bool) (*api.Client, error) {
	endpoint := firstNonEmpty(c.endpoint, a.globalEndpoint)
	token := firstNonEmpty(c.token, a.globalToken)
	cfg, err := a.source().Resolve(endpoint, token, needToken)
	if err != nil {
		return nil, err
	}
	if cfg.Endpoint == "" {
		return nil, errors.New("no endpoint configured: run \"chimein login --endpoint URL\", set CHIMEIN_ENDPOINT or pass --endpoint")
	}
	if needToken && cfg.Token == "" {
		return nil, errors.New("no token configured: run \"chimein login\", set CHIMEIN_TOKEN or pass --token")
	}
	return api.New(cfg.Endpoint, cfg.Token, a.Version), nil
}

// readLine returns io.EOF only when no more input is available. A final line
// without a trailing newline is still returned.
func (a *App) readLine() (string, error) {
	line, err := a.in.ReadString('\n')
	if err != nil && (err != io.EOF || line == "") {
		return "", err
	}
	return strings.TrimRight(line, "\r\n"), nil
}

// confirm asks a yes/no question on stderr. End of input counts as no.
func (a *App) confirm(question string) (bool, error) {
	fmt.Fprintf(a.Stderr, "%s [y/N] ", question)
	line, err := a.readLine()
	if err == io.EOF {
		fmt.Fprintln(a.Stderr)
		return false, nil
	}
	if err != nil {
		return false, err
	}
	switch strings.ToLower(strings.TrimSpace(line)) {
	case "y", "yes":
		return true, nil
	}
	return false, nil
}

func (a *App) aborted() error {
	fmt.Fprintln(a.Stderr, "Aborted.")
	return errReported
}

// printJSON indents the server's bytes instead of re-encoding them, which
// would reorder keys and lose precision on large numbers.
func (a *App) printJSON(raw []byte) error {
	var buf bytes.Buffer
	if err := json.Indent(&buf, bytes.TrimSpace(raw), "", "  "); err != nil {
		return fmt.Errorf("invalid response from server: %w", err)
	}
	buf.WriteByte('\n')
	_, err := a.Stdout.Write(buf.Bytes())
	return err
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if v != "" {
			return v
		}
	}
	return ""
}

func plural(n int, noun string) string {
	if n == 1 {
		return fmt.Sprintf("1 %s", noun)
	}
	return fmt.Sprintf("%d %ss", n, noun)
}

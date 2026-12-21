package cli

import (
	"flag"
	"strings"
)

// reorderArgs moves flags in front of positional arguments. The flag package
// stops parsing at the first positional, which would turn "show ID --json"
// into three positionals. The flag set is consulted to know which flags
// consume the following argument as their value.
func reorderArgs(fs *flag.FlagSet, args []string) []string {
	var flags, positional []string
	for i := 0; i < len(args); i++ {
		arg := args[i]
		if arg == "--" {
			positional = append(positional, args[i+1:]...)
			break
		}
		// A lone "-" is a positional by convention (stdin or stdout).
		if len(arg) < 2 || arg[0] != '-' {
			positional = append(positional, arg)
			continue
		}
		flags = append(flags, arg)
		name := strings.TrimPrefix(strings.TrimPrefix(arg, "-"), "-")
		if strings.Contains(name, "=") {
			continue
		}
		// Unknown flags are passed through so the parser reports them.
		if f := fs.Lookup(name); f == nil || isBoolFlag(f) {
			continue
		}
		if i+1 < len(args) {
			i++
			flags = append(flags, args[i])
		}
	}
	// The explicit terminator keeps positionals that start with "-" (given
	// after "--" by the user) from being parsed as flags.
	out := make([]string, 0, len(args)+1)
	out = append(out, flags...)
	out = append(out, "--")
	return append(out, positional...)
}

func isBoolFlag(f *flag.Flag) bool {
	b, ok := f.Value.(interface{ IsBoolFlag() bool })
	return ok && b.IsBoolFlag()
}

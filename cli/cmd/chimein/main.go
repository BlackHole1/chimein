// Command chimein is the admin CLI for the chimein comment system.
package main

import (
	"context"
	"os"
	"runtime/debug"

	"github.com/BlackHole1/chimein/cli/internal/cli"
)

// version can be set at build time with -ldflags "-X main.version=v1.2.3".
var version = "dev"

func main() {
	os.Exit(cli.NewApp(resolveVersion()).Run(context.Background(), os.Args[1:]))
}

func resolveVersion() string {
	if version != "dev" {
		return version
	}
	// "go install module@version" sets no ldflags but records the module
	// version in the build info.
	if info, ok := debug.ReadBuildInfo(); ok && info.Main.Version != "" && info.Main.Version != "(devel)" {
		return info.Main.Version
	}
	return version
}

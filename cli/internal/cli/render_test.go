package cli

import (
	"flag"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/BlackHole1/chimein/cli/internal/api"
)

func TestReorderArgs(t *testing.T) {
	newSet := func() *flag.FlagSet {
		fs := flag.NewFlagSet("test", flag.ContinueOnError)
		fs.String("status", "", "")
		fs.Int("limit", 0, "")
		fs.Bool("json", false, "")
		fs.Bool("yes", false, "")
		return fs
	}
	tests := []struct {
		name string
		args []string
		want []string
	}{
		{"nothing", nil, []string{"--"}},
		{"only positionals", []string{"a", "b"}, []string{"--", "a", "b"}},
		{"flag after positional", []string{"a", "--json"}, []string{"--json", "--", "a"}},
		{"value flag after positional", []string{"a", "--status", "all", "b"}, []string{"--status", "all", "--", "a", "b"}},
		{"bool flag does not eat the next argument", []string{"--yes", "a", "b"}, []string{"--yes", "--", "a", "b"}},
		{"equals form", []string{"a", "--status=all", "b"}, []string{"--status=all", "--", "a", "b"}},
		{"bool with explicit value", []string{"a", "--json=false"}, []string{"--json=false", "--", "a"}},
		{"single dash flags", []string{"a", "-limit", "5", "-json"}, []string{"-limit", "5", "-json", "--", "a"}},
		{"negative number as a value", []string{"--limit", "-1", "a"}, []string{"--limit", "-1", "--", "a"}},
		{"interleaved", []string{"a", "--json", "b", "--limit", "5", "c"}, []string{"--json", "--limit", "5", "--", "a", "b", "c"}},
		{"terminator keeps dash ids positional", []string{"--json", "--", "-id", "--yes"}, []string{"--json", "--", "-id", "--yes"}},
		{"lone dash is positional", []string{"-", "--json"}, []string{"--json", "--", "-"}},
		{"unknown flag is passed through", []string{"a", "--nope", "b"}, []string{"--nope", "--", "a", "b"}},
		{"value flag at the very end", []string{"a", "--status"}, []string{"--status", "--", "a"}},
		{"help after positional", []string{"a", "-h"}, []string{"-h", "--", "a"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := reorderArgs(newSet(), tt.args)
			if !slices.Equal(got, tt.want) {
				t.Errorf("reorderArgs(%q) = %q, want %q", tt.args, got, tt.want)
			}
		})
	}

	t.Run("parses to the same result in any order", func(t *testing.T) {
		orders := [][]string{
			{"--status", "all", "--json", "id1", "id2"},
			{"id1", "id2", "--status", "all", "--json"},
			{"id1", "--status=all", "id2", "--json"},
			{"--json", "id1", "--status", "all", "id2"},
		}
		for _, args := range orders {
			fs := newSet()
			if err := fs.Parse(reorderArgs(fs, args)); err != nil {
				t.Fatalf("%q: %v", args, err)
			}
			if fs.Lookup("status").Value.String() != "all" || fs.Lookup("json").Value.String() != "true" ||
				!slices.Equal(fs.Args(), []string{"id1", "id2"}) {
				t.Errorf("%q parsed to status=%s json=%s args=%q", args,
					fs.Lookup("status").Value, fs.Lookup("json").Value, fs.Args())
			}
		}
	})
}

// The same reordering must hold end to end, including ids that begin with a
// dash when they follow the "--" terminator.
func TestFlagsAnywhere(t *testing.T) {
	tests := []struct {
		name string
		args []string
		want []string
	}{
		{"flags first", []string{"show", "--json", "c1"}, []string{"GET /admin/comments/c1"}},
		{"flags last", []string{"show", "c1", "--json"}, []string{"GET /admin/comments/c1"}},
		{"between ids", []string{"approve", "c1", "--token", adminToken, "c2"}, []string{"POST /admin/comments/c1/approve", "POST /admin/comments/c2/approve"}},
		{"dash id after terminator", []string{"show", "--json", "--", "-c9"}, []string{"GET /admin/comments/-c9"}},
		{"yes between ids", []string{"rm", "c3", "--yes", "c4"}, []string{"DELETE /admin/comments/c3", "DELETE /admin/comments/c4"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := newFake(t, seed())
			f.run(t, "", tt.args...)
			assertRequests(t, f, tt.want...)
		})
	}
}

func TestWrap(t *testing.T) {
	cjk := strings.Repeat("\u4e2d", 25) // 25 wide characters, 50 columns
	tests := []struct {
		name  string
		text  string
		width int
		want  []string
	}{
		{"short", "hello world", 20, []string{"hello world"}},
		{"breaks at spaces", "aaa bbb ccc ddd", 7, []string{"aaa bbb", "ccc ddd"}},
		{"exact fit", "aaaa bbb", 8, []string{"aaaa bbb"}},
		{"keeps newlines and blank lines", "one\n\ntwo three", 20, []string{"one", "", "two three"}},
		{"a line that fits keeps its spacing", "  a    b  ", 20, []string{"  a    b"}},
		{"a line that does not fit is reflowed", "  a    b c", 5, []string{"a b c"}},
		{"whitespace only", "   ", 10, []string{""}},
		{"wide characters count double", cjk, 20, []string{strings.Repeat("\u4e2d", 10), strings.Repeat("\u4e2d", 10), strings.Repeat("\u4e2d", 5)}},
		{"wide text after a short word", "hi " + cjk, 20, []string{"hi", strings.Repeat("\u4e2d", 10), strings.Repeat("\u4e2d", 10), strings.Repeat("\u4e2d", 5)}},
		{"words continue after cut wide text", strings.Repeat("\u4e2d", 12) + " ab cd", 20, []string{strings.Repeat("\u4e2d", 10), "\u4e2d\u4e2d ab cd"}},
		{"empty", "", 10, []string{""}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := wrap(tt.text, tt.width)
			if !slices.Equal(got, tt.want) {
				t.Errorf("wrap(%q, %d) = %q, want %q", tt.text, tt.width, got, tt.want)
			}
			for _, line := range got {
				if displayWidth(line) > tt.width {
					t.Errorf("line %q is wider than %d", line, tt.width)
				}
			}
		})
	}

	// A URL is more useful whole than cut to fit, so it gets a line of its own.
	url := "https://example.com/a/rather/long/path"
	got := wrap("see "+url+" for more", 20)
	if want := []string{"see", url, "for more"}; !slices.Equal(got, want) {
		t.Errorf("wrap with a long URL = %q, want %q", got, want)
	}
}

func TestRelativeAge(t *testing.T) {
	tests := []struct {
		age  time.Duration
		want string
	}{
		{-5 * time.Minute, "just now"},
		{0, "just now"},
		{59 * time.Second, "just now"},
		{time.Minute, "1m ago"},
		{59 * time.Minute, "59m ago"},
		{time.Hour, "1h ago"},
		{23 * time.Hour, "23h ago"},
		{24 * time.Hour, "1d ago"},
		{29 * 24 * time.Hour, "29d ago"},
		{30 * 24 * time.Hour, "1mo ago"},
		{364 * 24 * time.Hour, "12mo ago"},
		{365 * 24 * time.Hour, "1y ago"},
		{800 * 24 * time.Hour, "2y ago"},
	}
	for _, tt := range tests {
		if got := relativeAge(testNow, testNow.Add(-tt.age)); got != tt.want {
			t.Errorf("relativeAge(%v) = %q, want %q", tt.age, got, tt.want)
		}
	}
}

func TestListBodyRendering(t *testing.T) {
	long := strings.Repeat("lorem ipsum ", 60) + "the-very-end"
	f := newFake(t, []api.Comment{comment("c1", "pending", time.Hour, func(c *api.Comment) { c.Body = long })})

	res := f.run(t, "", "list")
	if strings.Contains(res.stdout, "the-very-end") {
		t.Errorf("a body over 600 characters must be truncated:\n%s", res.stdout)
	}
	assertContains(t, "stdout", res.stdout, "ipsum...\n")
	var shown int
	for _, line := range strings.Split(res.stdout, "\n") {
		if len(line) > 80 {
			t.Errorf("line longer than 80 columns: %q", line)
		}
		if body, ok := strings.CutPrefix(line, "    "); ok {
			shown += len(body) + 1
		}
	}
	if shown < 590 || shown > 610 {
		t.Errorf("%d body characters shown, want about 600", shown)
	}

	res = f.run(t, "", "list", "--full")
	assertContains(t, "stdout", res.stdout, "the-very-end\n")
	if strings.Contains(res.stdout, "...") {
		t.Errorf("--full must not truncate:\n%s", res.stdout)
	}
}

func TestBodyKeepsIndentation(t *testing.T) {
	f := newFake(t, []api.Comment{comment("c1", "pending", time.Hour, func(c *api.Comment) {
		c.Body = "Try this:\n\n\tif x {\n\t\treturn\n\t}\n  - a list item"
	})})
	res := f.run(t, "", "list")
	assertContains(t, "stdout", res.stdout,
		"    Try this:\n\n        if x {\n            return\n        }\n      - a list item\n")
}

func TestLocalTime(t *testing.T) {
	f := newFake(t, seed())
	var out, errOut strings.Builder
	app := &App{
		Stdin: strings.NewReader(""), Stdout: &out, Stderr: &errOut,
		Getenv:        func(key string) string { return f.env()[key] },
		UserConfigDir: func() (string, error) { return t.TempDir(), nil },
		Now:           func() time.Time { return testNow },
		Loc:           time.FixedZone("UTC+8", 8*60*60),
		Version:       "test",
	}
	if code := app.Run(t.Context(), []string{"show", "c1"}); code != 0 {
		t.Fatalf("exit code = %d: %s", code, errOut.String())
	}
	assertContains(t, "stdout", out.String(), "created:  3h ago (2026-12-21 17:00)\n")
}

func TestColor(t *testing.T) {
	f := newFake(t, seed())
	run := func(color bool, args ...string) string {
		var out, errOut strings.Builder
		app := &App{
			Stdin: strings.NewReader(""), Stdout: &out, Stderr: &errOut,
			Getenv:        func(key string) string { return f.env()[key] },
			UserConfigDir: func() (string, error) { return t.TempDir(), nil },
			Now:           func() time.Time { return testNow },
			Loc:           time.UTC,
			Color:         color,
			Version:       "test",
		}
		if code := app.Run(t.Context(), args); code != 0 {
			t.Fatalf("exit code = %d: %s", code, errOut.String())
		}
		return out.String()
	}

	colored := run(true, "list", "--status", "all")
	assertContains(t, "colored stdout", colored,
		"\x1b[33mpending \x1b[0m  c1  \x1b[2m3h ago (2026-12-21 09:00)\x1b[0m\n",
		"\x1b[32mapproved\x1b[0m  c3",
		"\x1b[31mrejected\x1b[0m  c4",
	)
	if plain := run(false, "list", "--status", "all"); strings.Contains(plain, "\x1b") {
		t.Errorf("escape codes without color:\n%q", plain)
	}
	// JSON is for machines and stays plain even on a terminal.
	if out := run(true, "list", "--json"); strings.Contains(out, "\x1b") {
		t.Errorf("escape codes in JSON output:\n%q", out)
	}
}

func TestColorEnabled(t *testing.T) {
	file, err := os.Create(filepath.Join(t.TempDir(), "out"))
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	unset := func(string) (string, bool) { return "", false }
	set := func(string) (string, bool) { return "1", true }

	if colorEnabled(file, unset) {
		t.Error("a regular file is not a terminal, want no color")
	}
	if runtime.GOOS == "windows" {
		t.Skip("no character device with a stable name to test the positive case")
	}
	// The null device is a character device like a terminal, which makes it
	// a stand-in that also exists on CI machines without a terminal.
	device, err := os.OpenFile(os.DevNull, os.O_WRONLY, 0)
	if err != nil {
		t.Fatal(err)
	}
	defer device.Close()
	if !colorEnabled(device, unset) {
		t.Error("character device without NO_COLOR: want color")
	}
	if colorEnabled(device, set) {
		t.Error("character device with NO_COLOR: want no color")
	}
	if colorEnabled(device, func(string) (string, bool) { return "", true }) {
		t.Error("NO_COLOR set to an empty value still counts as set: want no color")
	}
}

// Comment text comes from anonymous visitors and must not be able to drive
// the moderator's terminal.
func TestUntrustedTextIsEscaped(t *testing.T) {
	hostile := comment("c1", "pending", time.Hour, func(c *api.Comment) {
		c.Name = strPtr("Eve\x1b[2J")
		c.Email = strPtr("e@x\ny")
		c.Page = "/p\x07/"
		c.Body = "line one\r\nline\ttwo\x1b]0;title\x07 \u202egnp.exe\rspoof"
	})
	f := newFake(t, []api.Comment{hostile})

	outputs := map[string]string{
		"list":   f.run(t, "", "list").stdout,
		"show":   f.run(t, "", "show", "c1").stdout,
		"review": f.run(t, "q\n", "review").stdout,
	}
	del := f.run(t, "n\n", "delete", "c1")
	outputs["delete prompt"] = del.stderr

	for name, out := range outputs {
		for _, r := range out {
			if r == '\x1b' || r == '\x07' || r == '\r' || r == '\u202e' {
				t.Errorf("%s output contains raw control character %U:\n%q", name, r, out)
				break
			}
		}
	}
	assertContains(t, "list", outputs["list"],
		`/p\u0007/  Eve\u001b[2J <e@x\u000ay>`,
		"    line one\n    line    two\\u001b]0;title\\u0007 \\u202egnp.exe\\u000dspoof\n",
	)
	assertContains(t, "delete prompt", outputs["delete prompt"], `Eve\u001b[2J <e@x\u000ay>: line one`)
}

func TestFirstLine(t *testing.T) {
	tests := []struct{ body, want string }{
		{"hello", "hello"},
		{"\n\n  second  \nthird", "second"},
		{"", "(empty)"},
		{" \n ", "(empty)"},
		{strings.Repeat("x", 100), strings.Repeat("x", 60) + "..."},
	}
	for _, tt := range tests {
		if got := firstLine(tt.body); got != tt.want {
			t.Errorf("firstLine(%q) = %q, want %q", tt.body, got, tt.want)
		}
	}
}

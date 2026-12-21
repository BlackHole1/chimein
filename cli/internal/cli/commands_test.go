package cli

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCommands(t *testing.T) {
	tests := []struct {
		name         string
		args         []string
		wantRequests []string
		wantStdout   []string
		wantStderr   []string
		wantCode     int
	}{
		{
			name:         "list defaults to pending",
			args:         []string{"list"},
			wantRequests: []string{"GET /admin/comments?status=pending"},
			wantStdout: []string{
				"pending   c2  2h ago (2026-12-21 10:00)\n/blog/hello/  Anonymous  reply (depth 1)\n    A reply\n",
				"pending   c1  3h ago (2026-12-21 09:00)\n/blog/hello/  Ann <a@b.c>  3 likes\n    First comment\n    with a second line\n",
				"\n2 of 2 pending\n",
			},
		},
		{
			name:         "ls alias with every filter",
			args:         []string{"ls", "--status", "all", "--page", "/blog/hello/", "--limit", "1", "--offset", "1"},
			wantRequests: []string{"GET /admin/comments?limit=1&offset=1&page=%2Fblog%2Fhello%2F&status=all"},
			wantStdout:   []string{"pending   c1", "1 of 2 comments\n"},
		},
		{
			name:         "list approved",
			args:         []string{"list", "--status=approved"},
			wantRequests: []string{"GET /admin/comments?status=approved"},
			wantStdout:   []string{"approved  c3  3d ago (2026-12-18 12:00)\n/blog/other/  Bob\n    Body of c3\n", "1 of 1 approved\n"},
		},
		{
			name:         "list rejected shows months",
			args:         []string{"list", "--status", "rejected"},
			wantRequests: []string{"GET /admin/comments?status=rejected"},
			wantStdout:   []string{"rejected  c4  1mo ago (2026-11-11 12:00)", "1 of 1 rejected\n"},
		},
		{
			name:         "list with no match",
			args:         []string{"list", "--page", "/nope/"},
			wantRequests: []string{"GET /admin/comments?page=%2Fnope%2F&status=pending"},
			wantStdout:   []string{"No pending comments.\n"},
		},
		{
			name:       "list rejects a bad status before any request",
			args:       []string{"list", "--status", "spam"},
			wantStderr: []string{`invalid --status "spam"`, "Usage:\n  chimein list"},
			wantCode:   2,
		},
		{
			name:       "list rejects an out of range limit",
			args:       []string{"list", "--limit", "500"},
			wantStderr: []string{"invalid --limit 500"},
			wantCode:   2,
		},
		{
			name:       "list rejects a non-numeric limit",
			args:       []string{"list", "--limit", "many"},
			wantStderr: []string{"invalid value", "Usage:\n  chimein list"},
			wantCode:   2,
		},
		{
			name:       "list rejects positional arguments",
			args:       []string{"list", "extra"},
			wantStderr: []string{`unexpected argument "extra"`},
			wantCode:   2,
		},
		{
			name:         "show",
			args:         []string{"show", "c2"},
			wantRequests: []string{"GET /admin/comments/c2"},
			wantStdout: []string{
				"id:       c2\n", "status:   pending\n", "page:     /blog/hello/\n", "author:   Anonymous\n",
				"created:  2h ago (2026-12-21 10:00)\n", "reviewed: never\n", "likes:    0\n",
				"parent:   c1\n", "reply to: c1\n", "depth:    1\n", "\n    A reply\n",
			},
		},
		{
			name:         "show a reviewed comment",
			args:         []string{"show", "c3"},
			wantRequests: []string{"GET /admin/comments/c3"},
			wantStdout:   []string{"status:   approved\n", "author:   Bob\n", "reviewed: 2d ago (2026-12-19 12:00)\n", "locale:   zh-CN\n"},
		},
		{
			name:         "show missing comment",
			args:         []string{"show", "nope"},
			wantRequests: []string{"GET /admin/comments/nope"},
			wantStderr:   []string{"error: Comment not found (not_found)\n"},
			wantCode:     1,
		},
		{
			name:       "show needs an id",
			args:       []string{"show"},
			wantStderr: []string{"show takes exactly one comment ID", "chimein show ID [--json]"},
			wantCode:   2,
		},
		{
			name:         "approve several",
			args:         []string{"approve", "c1", "c2"},
			wantRequests: []string{"POST /admin/comments/c1/approve", "POST /admin/comments/c2/approve"},
			wantStdout:   []string{"approved c1  Ann <a@b.c> on /blog/hello/\n", "approved c2  Anonymous on /blog/hello/\n", "Approved 2 comments\n"},
		},
		{
			name:         "reject one",
			args:         []string{"reject", "c1"},
			wantRequests: []string{"POST /admin/comments/c1/reject"},
			wantStdout:   []string{"rejected c1  Ann <a@b.c> on /blog/hello/\n"},
		},
		{
			name:         "approve continues past a failing id",
			args:         []string{"approve", "nope", "c1"},
			wantRequests: []string{"POST /admin/comments/nope/approve", "POST /admin/comments/c1/approve"},
			wantStdout:   []string{"approved c1", "Approved 1 comment, 1 failed\n"},
			wantStderr:   []string{"error: nope: Comment not found (not_found)\n"},
			wantCode:     1,
		},
		{
			name:       "approve needs ids or --all",
			args:       []string{"approve"},
			wantStderr: []string{"approve needs at least one comment ID, or --all"},
			wantCode:   2,
		},
		{
			name:       "approve refuses ids together with --all",
			args:       []string{"approve", "c1", "--all"},
			wantStderr: []string{"either comment IDs or --all"},
			wantCode:   2,
		},
		{
			name:         "stats",
			args:         []string{"stats"},
			wantRequests: []string{"GET /admin/stats"},
			wantStdout:   []string{"pending:  2\napproved: 1\nrejected: 1\nprivate:  0\npages:    2\n"},
		},
		{
			name:         "stats as json",
			args:         []string{"stats", "--json"},
			wantRequests: []string{"GET /admin/stats"},
			wantStdout:   []string{"{\n  \"approved\": 1,\n  \"pages\": 2,\n  \"pending\": 2,\n  \"private\": 0,\n  \"rejected\": 1\n}\n"},
		},
		{
			name:         "config prints the object in server order",
			args:         []string{"config"},
			wantRequests: []string{"GET /admin/config"},
			wantStdout:   []string{"{\n  \"zeta\": true,\n  \"moderation\": \"manual\",\n  \"maxDepth\": 3\n}\n"},
		},
		{
			name:         "config as json keeps the wrapper",
			args:         []string{"config", "--json"},
			wantRequests: []string{"GET /admin/config"},
			wantStdout:   []string{"{\n  \"config\": {\n    \"zeta\": true,"},
		},
		{
			name:       "unknown command",
			args:       []string{"frobnicate"},
			wantStderr: []string{`error: unknown command "frobnicate"`, "Usage:\n  chimein <command>", "Commands:"},
			wantCode:   2,
		},
		{
			name:       "unknown flag",
			args:       []string{"stats", "--nope"},
			wantStderr: []string{"flag provided but not defined: -nope", "Usage:\n  chimein stats"},
			wantCode:   2,
		},
		{
			name:       "unknown global flag",
			args:       []string{"--nope", "stats"},
			wantStderr: []string{"unknown flag --nope", "Usage:"},
			wantCode:   2,
		},
		{
			name:       "version",
			args:       []string{"version"},
			wantStdout: []string{"chimein test\n"},
		},
		{
			name:       "version flag",
			args:       []string{"--version"},
			wantStdout: []string{"chimein test\n"},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := newFake(t, seed())
			res := f.run(t, "", tt.args...)
			if res.code != tt.wantCode {
				t.Errorf("exit code = %d, want %d\nstderr: %s", res.code, tt.wantCode, res.stderr)
			}
			assertRequests(t, f, tt.wantRequests...)
			assertContains(t, "stdout", res.stdout, tt.wantStdout...)
			assertContains(t, "stderr", res.stderr, tt.wantStderr...)
			if tt.wantCode == 0 && res.stderr != "" {
				t.Errorf("unexpected stderr: %s", res.stderr)
			}
			if tt.wantCode == 2 && res.stdout != "" {
				t.Errorf("usage errors must not write to stdout: %s", res.stdout)
			}
			for _, r := range f.recorded() {
				if r.Auth != "Bearer "+adminToken {
					t.Errorf("%s: Authorization = %q", r, r.Auth)
				}
				if r.Agent != "chimein-cli/test" {
					t.Errorf("%s: User-Agent = %q", r, r.Agent)
				}
			}
		})
	}
}

func TestJSONOutput(t *testing.T) {
	f := newFake(t, seed())

	var list struct {
		Comments []map[string]any `json:"comments"`
		Total    int              `json:"total"`
	}
	res := f.run(t, "", "list", "--json")
	if err := json.Unmarshal([]byte(res.stdout), &list); err != nil {
		t.Fatalf("list --json is not JSON: %v\n%s", err, res.stdout)
	}
	if list.Total != 2 || len(list.Comments) != 2 || list.Comments[0]["id"] != "c2" {
		t.Errorf("list --json = %s", res.stdout)
	}
	if !strings.HasPrefix(res.stdout, "{\n  \"comments\": [") {
		t.Errorf("list --json is not indented: %s", res.stdout)
	}

	var show struct {
		Comment map[string]any `json:"comment"`
	}
	res = f.run(t, "", "show", "c1", "--json")
	if err := json.Unmarshal([]byte(res.stdout), &show); err != nil {
		t.Fatalf("show --json is not JSON: %v\n%s", err, res.stdout)
	}
	if show.Comment["id"] != "c1" || show.Comment["email"] != "a@b.c" || show.Comment["parentId"] != nil {
		t.Errorf("show --json = %s", res.stdout)
	}
}

func TestErrorResponses(t *testing.T) {
	f := newFake(t, seed())
	env := f.env()
	env["CHIMEIN_TOKEN"] = "wrong"

	commands := [][]string{
		{"list"}, {"show", "c1"}, {"approve", "c1"}, {"reject", "c1"}, {"approve", "--all", "--yes"},
		{"delete", "c1", "--yes"}, {"delete", "c1"}, {"review"}, {"stats"}, {"config"},
	}
	for _, args := range commands {
		t.Run(strings.Join(args, " "), func(t *testing.T) {
			res := runApp(t, env, "y\n", args...)
			if res.code != 1 {
				t.Errorf("exit code = %d, want 1", res.code)
			}
			assertContains(t, "stderr", res.stderr, "Invalid admin token (unauthorized)")
			if res.stdout != "" {
				t.Errorf("unexpected stdout: %s", res.stdout)
			}
		})
	}
	if got := f.count("pending"); got != 2 {
		t.Errorf("pending = %d, the failed commands must not have changed anything", got)
	}
}

func TestMissingConfiguration(t *testing.T) {
	f := newFake(t, seed())
	tests := []struct {
		name string
		env  map[string]string
		args []string
		want string
	}{
		{"no endpoint", map[string]string{}, []string{"stats"}, "no endpoint configured"},
		{"no token", map[string]string{"CHIMEIN_ENDPOINT": f.srv.URL}, []string{"stats"}, "no token configured"},
		{"export without endpoint", map[string]string{}, []string{"export"}, "no endpoint configured"},
		{"bad endpoint", map[string]string{"CHIMEIN_ENDPOINT": "comments.example.com", "CHIMEIN_TOKEN": adminToken}, []string{"stats"}, "must start with http:// or https://"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			res := runApp(t, tt.env, "", tt.args...)
			if res.code != 1 {
				t.Errorf("exit code = %d, want 1", res.code)
			}
			assertContains(t, "stderr", res.stderr, tt.want)
			assertRequests(t, f)
		})
	}
}

func TestExport(t *testing.T) {
	t.Run("stdout without token", func(t *testing.T) {
		f := newFake(t, seed())
		res := runApp(t, map[string]string{"CHIMEIN_ENDPOINT": f.srv.URL}, "", "export")
		if res.code != 0 {
			t.Fatalf("exit code = %d, stderr: %s", res.code, res.stderr)
		}
		if res.stdout != exportBody {
			t.Errorf("stdout is not the raw body:\n%q", res.stdout)
		}
		assertRequests(t, f, "GET /api/export")
		if auth := f.recorded()[0].Auth; auth != "" {
			t.Errorf("export sent Authorization %q", auth)
		}
	})

	t.Run("never sends a configured token", func(t *testing.T) {
		for _, args := range [][]string{
			{"export", "--html"},
			{"export", "--html", "--token", adminToken},
			{"--token", adminToken, "export", "--html"},
		} {
			f := newFake(t, seed())
			if res := f.run(t, "", args...); res.code != 0 {
				t.Fatalf("%q: exit code = %d, stderr: %s", args, res.code, res.stderr)
			}
			assertRequests(t, f, "GET /api/export?html=1")
			if auth := f.recorded()[0].Auth; auth != "" {
				t.Errorf("%q sent Authorization %q", args, auth)
			}
		}
	})

	t.Run("options and output file", func(t *testing.T) {
		f := newFake(t, seed())
		out := filepath.Join(t.TempDir(), "chimein.json")
		res := f.run(t, "", "export", "-o", out, "--html", "--locale", "zh-CN", "--theme", "thread", "--palette", "dracula")
		if res.code != 0 {
			t.Fatalf("exit code = %d, stderr: %s", res.code, res.stderr)
		}
		assertRequests(t, f, "GET /api/export?html=1&locale=zh-CN&palette=dracula&theme=thread")
		data, err := os.ReadFile(out)
		if err != nil {
			t.Fatal(err)
		}
		if string(data) != exportBody {
			t.Errorf("file is not the raw body:\n%q", data)
		}
		if res.stdout != "" {
			t.Errorf("stdout must stay empty when writing a file: %q", res.stdout)
		}
		assertContains(t, "stderr", res.stderr, "Wrote ", out)
	})

	t.Run("failure leaves an existing file alone", func(t *testing.T) {
		f := newFake(t, seed())
		out := filepath.Join(t.TempDir(), "chimein.json")
		if err := os.WriteFile(out, []byte("previous build"), 0o644); err != nil {
			t.Fatal(err)
		}
		f.srv.Close()
		res := f.run(t, "", "export", "-o", out)
		if res.code != 1 {
			t.Errorf("exit code = %d, want 1", res.code)
		}
		if data, _ := os.ReadFile(out); string(data) != "previous build" {
			t.Errorf("file was overwritten: %q", data)
		}
	})
}

func TestHelp(t *testing.T) {
	tests := []struct {
		name string
		args []string
		want []string
	}{
		{"no arguments", nil, []string{"Usage:\n  chimein <command>", "Commands:", "CHIMEIN_ENDPOINT"}},
		{"help", []string{"help"}, []string{"Commands:", "  review ", "  delete    Permanently delete comments and their replies (alias: rm)"}},
		{"-h", []string{"-h"}, []string{"Commands:"}},
		{"--help", []string{"--help"}, []string{"Commands:"}},
		{"help list", []string{"help", "list"}, []string{"Usage:\n  chimein list", "Aliases:\n  ls", "--status STATUS", "(default pending)", "-h, --help", "Examples:\n  chimein list"}},
		{"help alias", []string{"help", "rm"}, []string{"Usage:\n  chimein delete ID... [--yes]", "--yes"}},
		{"list -h", []string{"list", "-h"}, []string{"Usage:\n  chimein list", "Examples:"}},
		{"help flag after positional", []string{"show", "c1", "--help"}, []string{"Usage:\n  chimein show ID [--json]"}},
		{"export", []string{"export", "--help"}, []string{"-o FILE", "--locale TAG", "--theme NAME", "--palette NAME", "chimein export -o data/chimein.json"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			res := runApp(t, map[string]string{}, "", tt.args...)
			if res.code != 0 || res.stderr != "" {
				t.Errorf("exit code = %d, stderr = %q", res.code, res.stderr)
			}
			assertContains(t, "stdout", res.stdout, tt.want...)
		})
	}

	// Every command documents its usage, flags and at least one example.
	for _, build := range commands {
		info := build().info()
		t.Run("command "+info.name, func(t *testing.T) {
			res := runApp(t, map[string]string{}, "", info.name, "--help")
			if res.code != 0 {
				t.Errorf("exit code = %d", res.code)
			}
			assertContains(t, "stdout", res.stdout, info.summary, "Usage:\n  chimein "+info.name, "Flags:", "Examples:\n  chimein ")
			wantToken := info.name != "help" && info.name != "version"
			if got := strings.Contains(res.stdout, "--token"); got != wantToken {
				t.Errorf("--token in help = %v, want %v", got, wantToken)
			}
		})
	}

	res := runApp(t, map[string]string{}, "", "help", "frobnicate")
	if res.code != 2 {
		t.Errorf("help for an unknown command: exit code = %d, want 2", res.code)
	}
}

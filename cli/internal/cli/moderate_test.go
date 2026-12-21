package cli

import (
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/BlackHole1/chimein/cli/internal/api"
)

// manyPending builds n pending comments plus one approved one that --all
// must leave alone.
func manyPending(n int) []api.Comment {
	comments := []api.Comment{comment("done", "approved", time.Minute)}
	for i := range n {
		comments = append(comments, comment(fmt.Sprintf("p%03d", i), "pending", time.Duration(i+1)*time.Hour))
	}
	return comments
}

func TestModerateAllPaging(t *testing.T) {
	for _, action := range []string{"approve", "reject"} {
		t.Run(action, func(t *testing.T) {
			f := newFake(t, manyPending(450))
			res := f.run(t, "", action, "--all", "--yes")
			if res.code != 0 {
				t.Fatalf("exit code = %d, stderr: %s", res.code, res.stderr)
			}

			log := f.log()
			wantLists := []string{
				"GET /admin/comments?limit=200&status=pending",
				"GET /admin/comments?limit=200&offset=200&status=pending",
				"GET /admin/comments?limit=200&offset=400&status=pending",
			}
			// Every page must be fetched before the first change: paging by
			// offset through a list that is shrinking would skip comments.
			if len(log) != 3+450 || !slices.Equal(log[:3], wantLists) {
				t.Fatalf("got %d requests, first ones %q", len(log), log[:min(4, len(log))])
			}
			seen := map[string]bool{}
			for _, line := range log[3:] {
				if !strings.HasPrefix(line, "POST /admin/comments/p") || !strings.HasSuffix(line, "/"+action) {
					t.Fatalf("unexpected request %q", line)
				}
				seen[line] = true
			}
			if len(seen) != 450 {
				t.Errorf("%d distinct comments moderated, want 450", len(seen))
			}
			if got := f.count("pending"); got != 0 {
				t.Errorf("%d comments still pending", got)
			}
			if f.status("done") != "approved" {
				t.Errorf("a non-pending comment was touched")
			}
			summary := map[string]string{"approve": "Approved 450 comments\n", "reject": "Rejected 450 comments\n"}[action]
			if !strings.HasSuffix(res.stdout, summary) {
				t.Errorf("stdout does not end with %q", summary)
			}
			if res.stderr != "" {
				t.Errorf("--yes must not prompt: %q", res.stderr)
			}
		})
	}
}

func TestModerateAllConfirmation(t *testing.T) {
	tests := []struct {
		name        string
		stdin       string
		wantCode    int
		wantPending int
	}{
		{"yes", "y\n", 0, 0},
		{"yes spelled out", "YES\n", 0, 0},
		{"yes without newline", "y", 0, 0},
		{"no", "n\n", 1, 2},
		{"empty answer", "\n", 1, 2},
		{"end of input", "", 1, 2},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := newFake(t, seed())
			res := f.run(t, tt.stdin, "approve", "--all")
			if res.code != tt.wantCode {
				t.Errorf("exit code = %d, want %d", res.code, tt.wantCode)
			}
			assertContains(t, "stderr", res.stderr, "Approve all 2 pending comments? [y/N] ")
			if strings.Contains(res.stdout, "[y/N]") {
				t.Errorf("the prompt must go to stderr, stdout: %s", res.stdout)
			}
			if got := f.count("pending"); got != tt.wantPending {
				t.Errorf("pending = %d, want %d", got, tt.wantPending)
			}
			if tt.wantCode != 0 {
				assertContains(t, "stderr", res.stderr, "Aborted.")
				assertRequests(t, f, "GET /admin/comments?limit=200&status=pending")
			}
		})
	}
}

func TestModerateAllNothingPending(t *testing.T) {
	f := newFake(t, []api.Comment{comment("done", "approved", time.Hour)})
	res := f.run(t, "", "reject", "--all")
	if res.code != 0 {
		t.Errorf("exit code = %d", res.code)
	}
	assertContains(t, "stdout", res.stdout, "No pending comments.")
	if res.stderr != "" {
		t.Errorf("nothing to confirm, but stderr = %q", res.stderr)
	}
}

func TestDelete(t *testing.T) {
	tests := []struct {
		name         string
		args         []string
		stdin        string
		wantCode     int
		wantRequests []string
		wantStdout   []string
		wantStderr   []string
		wantLeft     []string
		wantGone     []string
	}{
		{
			name:         "confirmed",
			args:         []string{"delete", "c1"},
			stdin:        "y\n",
			wantRequests: []string{"GET /admin/comments/c1", "DELETE /admin/comments/c1"},
			wantStdout:   []string{"deleted c1  2 rows removed, replies included\n"},
			wantStderr: []string{
				"About to permanently delete 1 comment (replies are removed too):\n  c1  Ann <a@b.c>: First comment\n",
				"Delete? [y/N] ",
			},
			wantGone: []string{"c1", "c2"},
			wantLeft: []string{"c3", "c4"},
		},
		{
			name:         "declined",
			args:         []string{"delete", "c1"},
			stdin:        "n\n",
			wantCode:     1,
			wantRequests: []string{"GET /admin/comments/c1"},
			wantStderr:   []string{"  c1  Ann <a@b.c>: First comment\n", "Delete? [y/N] ", "Aborted."},
			wantLeft:     []string{"c1", "c2", "c3", "c4"},
		},
		{
			name:         "end of input declines",
			args:         []string{"rm", "c1"},
			stdin:        "",
			wantCode:     1,
			wantRequests: []string{"GET /admin/comments/c1"},
			wantStderr:   []string{"Aborted."},
			wantLeft:     []string{"c1", "c2", "c3", "c4"},
		},
		{
			name:         "--yes skips the prompt and the lookups",
			args:         []string{"rm", "--yes", "c3", "c4"},
			wantRequests: []string{"DELETE /admin/comments/c3", "DELETE /admin/comments/c4"},
			wantStdout:   []string{"deleted c3  1 row removed\n", "deleted c4  1 row removed\n", "Removed 2 rows in total, replies included\n"},
			wantGone:     []string{"c3", "c4"},
			wantLeft:     []string{"c1", "c2"},
		},
		{
			name:         "--yes after the ids",
			args:         []string{"delete", "c3", "--yes"},
			wantRequests: []string{"DELETE /admin/comments/c3"},
			wantStdout:   []string{"deleted c3  1 row removed\n"},
			wantGone:     []string{"c3"},
		},
		{
			name:         "several with one unknown id",
			args:         []string{"delete", "c3", "nope", "c4"},
			stdin:        "yes\n",
			wantCode:     1,
			wantRequests: []string{"GET /admin/comments/c3", "GET /admin/comments/nope", "GET /admin/comments/c4", "DELETE /admin/comments/c3", "DELETE /admin/comments/c4"},
			wantStdout:   []string{"Removed 2 rows in total"},
			wantStderr: []string{
				"error: nope: Comment not found (not_found)\n",
				"About to permanently delete 2 comments",
				"  c3  Bob: Body of c3\n",
				"  c4  Anonymous: Body of c4\n",
			},
			wantGone: []string{"c3", "c4"},
		},
		{
			name:         "only unknown ids never prompts",
			args:         []string{"delete", "nope"},
			stdin:        "y\n",
			wantCode:     1,
			wantRequests: []string{"GET /admin/comments/nope"},
			wantStderr:   []string{"error: nope: Comment not found (not_found)\n"},
			wantLeft:     []string{"c1", "c2", "c3", "c4"},
		},
		{
			name:         "parent and its reply with --yes",
			args:         []string{"rm", "c1", "c2", "--yes"},
			wantRequests: []string{"DELETE /admin/comments/c1", "DELETE /admin/comments/c2"},
			wantStdout:   []string{"deleted c1  2 rows removed, replies included\n", "gone c2  already removed\n", "Removed 2 rows in total, replies included\n"},
			wantGone:     []string{"c1", "c2"},
			wantLeft:     []string{"c3", "c4"},
		},
		{
			name:         "parent and its reply, confirmed",
			args:         []string{"delete", "c1", "c2"},
			stdin:        "y\n",
			wantRequests: []string{"GET /admin/comments/c1", "GET /admin/comments/c2", "DELETE /admin/comments/c1", "DELETE /admin/comments/c2"},
			wantStdout:   []string{"gone c2  already removed\n", "Removed 2 rows in total"},
			wantStderr:   []string{"About to permanently delete 2 comments", "  c2  Anonymous: A reply\n"},
			wantGone:     []string{"c1", "c2"},
		},
		{
			name:         "unknown id with --yes is an error",
			args:         []string{"rm", "nope", "c3", "--yes"},
			wantCode:     1,
			wantRequests: []string{"DELETE /admin/comments/nope", "DELETE /admin/comments/c3"},
			wantStdout:   []string{"deleted c3  1 row removed\n"},
			wantStderr:   []string{"error: nope: Comment not found (not_found)\n"},
			wantGone:     []string{"c3"},
			wantLeft:     []string{"c1", "c2", "c4"},
		},
		{
			name:       "needs an id",
			args:       []string{"delete", "--yes"},
			wantCode:   2,
			wantStderr: []string{"delete needs at least one comment ID"},
			wantLeft:   []string{"c1", "c2", "c3", "c4"},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := newFake(t, seed())
			res := f.run(t, tt.stdin, tt.args...)
			if res.code != tt.wantCode {
				t.Errorf("exit code = %d, want %d\nstderr: %s", res.code, tt.wantCode, res.stderr)
			}
			assertRequests(t, f, tt.wantRequests...)
			assertContains(t, "stdout", res.stdout, tt.wantStdout...)
			assertContains(t, "stderr", res.stderr, tt.wantStderr...)
			if strings.Contains(res.stdout, "[y/N]") {
				t.Errorf("the prompt must go to stderr, stdout: %s", res.stdout)
			}
			if tt.name == "only unknown ids never prompts" && strings.Contains(res.stderr, "[y/N]") {
				t.Errorf("prompted with nothing to delete: %s", res.stderr)
			}
			for _, id := range tt.wantLeft {
				if f.status(id) == "missing" {
					t.Errorf("%s was deleted", id)
				}
			}
			for _, id := range tt.wantGone {
				if f.status(id) != "missing" {
					t.Errorf("%s still exists", id)
				}
			}
		})
	}
}

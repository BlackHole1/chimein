package cli

import (
	"strings"
	"testing"
	"time"

	"github.com/BlackHole1/chimein/cli/internal/api"
)

// reviewQueue has five pending comments, r1 being the oldest, plus one that
// is already approved.
func reviewQueue() []api.Comment {
	return []api.Comment{
		comment("r1", "pending", 5*time.Hour),
		comment("r2", "pending", 4*time.Hour),
		comment("r3", "pending", 3*time.Hour),
		comment("r4", "pending", 2*time.Hour, func(c *api.Comment) { c.Page = "/blog/other/" }),
		comment("r5", "pending", 1*time.Hour),
		comment("done", "approved", time.Minute),
	}
}

func TestReview(t *testing.T) {
	const list = "GET /admin/comments?limit=200&status=pending"
	tests := []struct {
		name         string
		args         []string
		stdin        string
		wantRequests []string
		wantTally    string
		wantStatus   map[string]string
		wantStdout   []string
		wantStderr   []string
	}{
		{
			name:  "every action, oldest first",
			args:  []string{"review"},
			stdin: "a\nr\nd\ns\nq\n",
			wantRequests: []string{
				list,
				"POST /admin/comments/r1/approve",
				"POST /admin/comments/r2/reject",
				"DELETE /admin/comments/r3",
			},
			wantTally:  "Review finished: 1 approved, 1 rejected, 1 deleted, 1 skipped, 1 not reviewed\n",
			wantStatus: map[string]string{"r1": "approved", "r2": "rejected", "r3": "missing", "r4": "pending", "r5": "pending"},
			wantStdout: []string{"[1/5]\npending   r1  5h ago", "[5/5]\npending   r5", "approved\n", "rejected\n", "deleted (1 row removed)\n", "skipped\n"},
			wantStderr: []string{reviewPrompt},
		},
		{
			name:         "words, case and surrounding spaces are accepted",
			args:         []string{"review"},
			stdin:        "Approve\n  R \nSKIP\nquit\n",
			wantRequests: []string{list, "POST /admin/comments/r1/approve", "POST /admin/comments/r2/reject"},
			wantTally:    "Review finished: 1 approved, 1 rejected, 0 deleted, 1 skipped, 2 not reviewed\n",
			wantStatus:   map[string]string{"r1": "approved", "r2": "rejected", "r3": "pending"},
		},
		{
			name:         "unknown answers ask again for the same comment",
			args:         []string{"review"},
			stdin:        "x\n\nwhat\na\nq\n",
			wantRequests: []string{list, "POST /admin/comments/r1/approve"},
			wantTally:    "Review finished: 1 approved, 0 rejected, 0 deleted, 0 skipped, 4 not reviewed\n",
			wantStatus:   map[string]string{"r1": "approved", "r2": "pending"},
			wantStderr:   []string{"Please answer a, r, d, s or q.\n"},
		},
		{
			name:         "end of input stops cleanly",
			args:         []string{"review"},
			stdin:        "a\ns\n",
			wantRequests: []string{list, "POST /admin/comments/r1/approve"},
			wantTally:    "Review finished: 1 approved, 0 rejected, 0 deleted, 1 skipped, 3 not reviewed\n",
			wantStatus:   map[string]string{"r1": "approved", "r2": "pending", "r3": "pending"},
		},
		{
			name:         "last line without newline still counts",
			args:         []string{"review"},
			stdin:        "s\nr",
			wantRequests: []string{list, "POST /admin/comments/r2/reject"},
			wantTally:    "Review finished: 0 approved, 1 rejected, 0 deleted, 1 skipped, 3 not reviewed\n",
			wantStatus:   map[string]string{"r1": "pending", "r2": "rejected"},
		},
		{
			name:         "empty input changes nothing",
			args:         []string{"review"},
			stdin:        "",
			wantRequests: []string{list},
			wantTally:    "Review finished: 0 approved, 0 rejected, 0 deleted, 0 skipped, 5 not reviewed\n",
			wantStatus:   map[string]string{"r1": "pending", "r5": "pending"},
		},
		{
			name:  "whole queue",
			args:  []string{"review"},
			stdin: "a\na\na\na\na\na\na\n",
			wantRequests: []string{
				list,
				"POST /admin/comments/r1/approve", "POST /admin/comments/r2/approve", "POST /admin/comments/r3/approve",
				"POST /admin/comments/r4/approve", "POST /admin/comments/r5/approve",
			},
			wantTally:  "Review finished: 5 approved, 0 rejected, 0 deleted, 0 skipped\n",
			wantStatus: map[string]string{"r5": "approved", "done": "approved"},
		},
		{
			name:         "page filter",
			args:         []string{"review", "--page", "/blog/other/"},
			stdin:        "r\n",
			wantRequests: []string{"GET /admin/comments?limit=200&page=%2Fblog%2Fother%2F&status=pending", "POST /admin/comments/r4/reject"},
			wantTally:    "Review finished: 0 approved, 1 rejected, 0 deleted, 0 skipped\n",
			wantStatus:   map[string]string{"r4": "rejected", "r1": "pending"},
			wantStdout:   []string{"[1/1]\npending   r4"},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := newFake(t, reviewQueue())
			res := f.run(t, tt.stdin, tt.args...)
			if res.code != 0 {
				t.Errorf("exit code = %d, stderr: %s", res.code, res.stderr)
			}
			assertRequests(t, f, tt.wantRequests...)
			if !strings.HasSuffix(res.stdout, tt.wantTally) {
				t.Errorf("stdout does not end with the tally %q:\n%s", tt.wantTally, res.stdout)
			}
			assertContains(t, "stdout", res.stdout, tt.wantStdout...)
			assertContains(t, "stderr", res.stderr, tt.wantStderr...)
			for id, want := range tt.wantStatus {
				if got := f.status(id); got != want {
					t.Errorf("%s is %s, want %s", id, got, want)
				}
			}
		})
	}
}

func TestReviewOrder(t *testing.T) {
	f := newFake(t, reviewQueue())
	res := f.run(t, "s\ns\ns\ns\ns\n", "review")
	last := -1
	for _, id := range []string{"r1", "r2", "r3", "r4", "r5"} {
		at := strings.Index(res.stdout, "pending   "+id)
		if at <= last {
			t.Fatalf("%s is not shown after the older comments:\n%s", id, res.stdout)
		}
		last = at
	}
}

func TestReviewShowsFullBody(t *testing.T) {
	long := strings.Repeat("word ", 200)
	f := newFake(t, []api.Comment{comment("r1", "pending", time.Hour, func(c *api.Comment) { c.Body = long + "the-end" })})
	res := f.run(t, "s\n", "review")
	assertContains(t, "stdout", res.stdout, "the-end")
}

func TestReviewNothingPending(t *testing.T) {
	f := newFake(t, []api.Comment{comment("done", "approved", time.Hour)})
	res := f.run(t, "a\n", "review")
	if res.code != 0 || res.stdout != "No pending comments.\n" || res.stderr != "" {
		t.Errorf("code %d, stdout %q, stderr %q", res.code, res.stdout, res.stderr)
	}
}

// Deleting a comment removes its replies on the server, so a reply that is
// still queued locally answers 404 afterwards. That is not a failure.
func TestReviewReplyRemovedWithParent(t *testing.T) {
	f := newFake(t, []api.Comment{
		comment("parent", "pending", 2*time.Hour),
		comment("child", "pending", time.Hour, func(c *api.Comment) { c.ParentID, c.Depth = strPtr("parent"), 1 }),
	})
	res := f.run(t, "d\na\n", "review")
	if res.code != 0 {
		t.Errorf("exit code = %d, stderr: %s", res.code, res.stderr)
	}
	assertRequests(t, f,
		"GET /admin/comments?limit=200&status=pending",
		"DELETE /admin/comments/parent",
		"POST /admin/comments/child/approve",
	)
	assertContains(t, "stdout", res.stdout,
		"deleted (2 rows removed, replies included)\n",
		"no longer exists, skipped\n",
		"Review finished: 0 approved, 0 rejected, 1 deleted, 0 skipped, 1 already gone\n",
	)
}

func TestReviewReportsFailures(t *testing.T) {
	f := newFake(t, reviewQueue())
	f.failWrites = true
	res := f.run(t, "a\ns\nq\n", "review")
	if res.code != 1 {
		t.Errorf("exit code = %d, want 1", res.code)
	}
	assertContains(t, "stderr", res.stderr, "error: r1: Database is unavailable (internal_error)\n")
	assertContains(t, "stdout", res.stdout, "Review finished: 0 approved, 0 rejected, 0 deleted, 1 skipped, 1 failed, 3 not reviewed\n")
	if got := f.count("pending"); got != 5 {
		t.Errorf("pending = %d, want 5", got)
	}
}

package cli

import (
	"strings"
	"testing"
	"time"

	"github.com/BlackHole1/chimein/cli/internal/api"
)

// privateSeed has one comment sent to the site owner alone, one public
// comment, and one that its author deleted while it had replies.
func privateSeed() []api.Comment {
	return []api.Comment{
		comment("p1", "pending", 3*time.Hour, func(c *api.Comment) { c.Private, c.Body = true, "For you alone" }),
		comment("p2", "pending", 2*time.Hour),
		comment("p3", "approved", time.Hour, func(c *api.Comment) { c.Deleted, c.Body = true, "" }),
	}
}

func TestPrivateCommentsAreMarked(t *testing.T) {
	f := newFake(t, privateSeed())

	res := f.run(t, "", "list")
	assertContains(t, "stdout", res.stdout, "/blog/hello/  Anonymous  private\n    For you alone\n")
	if strings.Count(res.stdout, "private") != 1 {
		t.Errorf("only the private comment may be marked:\n%s", res.stdout)
	}

	res = f.run(t, "", "show", "p1")
	assertContains(t, "stdout", res.stdout, "visible:  to you only, never published\n")
	res = f.run(t, "", "show", "p2")
	if strings.Contains(res.stdout, "visible:") {
		t.Errorf("a public comment has no visibility line:\n%s", res.stdout)
	}
}

func TestListPrivateOnly(t *testing.T) {
	f := newFake(t, privateSeed())
	res := f.run(t, "", "list", "--status", "all", "--private")
	assertRequests(t, f, "GET /admin/comments?private=1&status=all")
	assertContains(t, "stdout", res.stdout, "pending   p1", "1 of 1 comments\n")
	if strings.Contains(res.stdout, "p2") {
		t.Errorf("--private must leave public comments out:\n%s", res.stdout)
	}
}

func TestReviewSaysAPrivateCommentStaysPrivate(t *testing.T) {
	f := newFake(t, privateSeed())
	res := f.run(t, "a\na\n", "review")
	assertContains(t, "stdout", res.stdout, "approved (stays private)\n", "approved\n", "Review finished: 2 approved")
	if strings.Count(res.stdout, "stays private") != 1 {
		t.Errorf("only the private comment keeps the note:\n%s", res.stdout)
	}
}

func TestDeletedCommentSaysSo(t *testing.T) {
	f := newFake(t, privateSeed())
	res := f.run(t, "", "list", "--status", "approved")
	assertContains(t, "stdout", res.stdout, "    (deleted by its author, kept for its replies)\n")
	res = f.run(t, "", "show", "p3")
	assertContains(t, "stdout", res.stdout, "(deleted by its author, kept for its replies)\n")
}

func TestStatsCountsPrivate(t *testing.T) {
	f := newFake(t, privateSeed())
	res := f.run(t, "", "stats")
	assertContains(t, "stdout", res.stdout, "private:  1\n")
}

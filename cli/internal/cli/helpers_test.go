package cli

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/BlackHole1/chimein/cli/internal/api"
)

const adminToken = "s3cret-token"

var testNow = time.Date(2026, 12, 21, 12, 0, 0, 0, time.UTC)

type request struct {
	Method string
	Path   string
	Query  string
	Auth   string
	Agent  string
}

func (r request) String() string {
	if r.Query == "" {
		return r.Method + " " + r.Path
	}
	return r.Method + " " + r.Path + "?" + r.Query
}

// fake is a stateful stand-in for the Worker: moderating or deleting a
// comment changes what later list requests return, like the real thing.
type fake struct {
	srv *httptest.Server

	mu       sync.Mutex
	comments []api.Comment
	requests []request

	// failWrites makes every state-changing admin request answer 500.
	failWrites bool
}

func strPtr(s string) *string { return &s }

// comment builds a fixture created the given duration before testNow.
func comment(id, status string, age time.Duration, edit ...func(*api.Comment)) api.Comment {
	c := api.Comment{
		ID:        id,
		Page:      "/blog/hello/",
		Body:      "Body of " + id,
		Status:    status,
		CreatedAt: testNow.Add(-age).UnixMilli(),
	}
	for _, fn := range edit {
		fn(&c)
	}
	return c
}

// seed is the default data set: two pending (one a reply), one approved, one
// rejected.
func seed() []api.Comment {
	return []api.Comment{
		comment("c1", "pending", 3*time.Hour, func(c *api.Comment) {
			c.Name, c.Email, c.Body, c.Likes = strPtr("Ann"), strPtr("a@b.c"), "First comment\nwith a second line", 3
		}),
		comment("c2", "pending", 2*time.Hour, func(c *api.Comment) {
			c.ParentID, c.ReplyToID, c.Depth, c.Body = strPtr("c1"), strPtr("c1"), 1, "A reply"
		}),
		comment("c3", "approved", 3*24*time.Hour, func(c *api.Comment) {
			reviewed := testNow.Add(-2 * 24 * time.Hour).UnixMilli()
			c.Page, c.Name, c.Locale, c.ReviewedAt = "/blog/other/", strPtr("Bob"), strPtr("zh-CN"), &reviewed
		}),
		comment("c4", "rejected", 40*24*time.Hour, func(c *api.Comment) { c.Page = "/blog/other/" }),
	}
}

func newFake(t *testing.T, comments []api.Comment) *fake {
	t.Helper()
	f := &fake{comments: slices.Clone(comments)}
	slices.SortStableFunc(f.comments, func(x, y api.Comment) int { return int(y.CreatedAt - x.CreatedAt) })

	mux := http.NewServeMux()
	mux.HandleFunc("GET /admin/comments", f.admin(f.list))
	mux.HandleFunc("GET /admin/comments/{id}", f.admin(f.get))
	mux.HandleFunc("POST /admin/comments/{id}/approve", f.admin(f.setStatus("approved")))
	mux.HandleFunc("POST /admin/comments/{id}/reject", f.admin(f.setStatus("rejected")))
	mux.HandleFunc("DELETE /admin/comments/{id}", f.admin(f.remove))
	mux.HandleFunc("GET /admin/stats", f.admin(f.stats))
	mux.HandleFunc("GET /admin/config", f.admin(func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(`{"config":{"zeta":true,"moderation":"manual","maxDepth":3}}`))
	}))
	mux.HandleFunc("GET /api/export", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(exportBody))
	})
	f.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f.mu.Lock()
		defer f.mu.Unlock()
		f.requests = append(f.requests, request{
			Method: r.Method,
			Path:   r.URL.Path,
			Query:  r.URL.RawQuery,
			Auth:   r.Header.Get("Authorization"),
			Agent:  r.Header.Get("User-Agent"),
		})
		w.Header().Set("Content-Type", "application/json")
		mux.ServeHTTP(w, r)
	}))
	t.Cleanup(f.srv.Close)
	return f
}

// The compact, oddly spaced body proves export output is passed through
// byte for byte.
const exportBody = `{"config":{},"generatedAt":1766280000000,   "pages":{"/blog/hello/":{"comments":[],"html":"<section>hi</section>"}}}`

func writeError(w http.ResponseWriter, status int, code, message string) {
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(map[string]any{"error": map[string]string{"code": code, "message": message}})
}

func (f *fake) admin(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+adminToken {
			writeError(w, http.StatusUnauthorized, "unauthorized", "Invalid admin token")
			return
		}
		if f.failWrites && r.Method != http.MethodGet {
			writeError(w, http.StatusInternalServerError, "internal_error", "Database is unavailable")
			return
		}
		next(w, r)
	}
}

func (f *fake) list(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	status := q.Get("status")
	if status == "" {
		status = "pending"
	}
	limit := 50
	if raw := q.Get("limit"); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 || n > 200 {
			writeError(w, http.StatusBadRequest, "bad_request", "Invalid limit")
			return
		}
		limit = n
	}
	offset, _ := strconv.Atoi(q.Get("offset"))

	matched := []api.Comment{}
	for _, c := range f.comments {
		if (status == "all" || c.Status == status) && (q.Get("page") == "" || c.Page == q.Get("page")) && (q.Get("private") == "" || c.Private) {
			matched = append(matched, c)
		}
	}
	total := len(matched)
	matched = matched[min(offset, total):]
	matched = matched[:min(limit, len(matched))]
	json.NewEncoder(w).Encode(map[string]any{"comments": matched, "total": total})
}

func (f *fake) find(id string) int {
	return slices.IndexFunc(f.comments, func(c api.Comment) bool { return c.ID == id })
}

func (f *fake) get(w http.ResponseWriter, r *http.Request) {
	i := f.find(r.PathValue("id"))
	if i < 0 {
		writeError(w, http.StatusNotFound, "not_found", "Comment not found")
		return
	}
	json.NewEncoder(w).Encode(map[string]any{"comment": f.comments[i]})
}

func (f *fake) setStatus(status string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		i := f.find(r.PathValue("id"))
		if i < 0 {
			writeError(w, http.StatusNotFound, "not_found", "Comment not found")
			return
		}
		reviewed := testNow.UnixMilli()
		f.comments[i].Status = status
		f.comments[i].ReviewedAt = &reviewed
		json.NewEncoder(w).Encode(map[string]any{"comment": f.comments[i]})
	}
}

func (f *fake) remove(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if f.find(id) < 0 {
		writeError(w, http.StatusNotFound, "not_found", "Comment not found")
		return
	}
	before := len(f.comments)
	f.comments = slices.DeleteFunc(f.comments, func(c api.Comment) bool {
		return c.ID == id || (c.ParentID != nil && *c.ParentID == id)
	})
	json.NewEncoder(w).Encode(map[string]int{"deleted": before - len(f.comments)})
}

func (f *fake) stats(w http.ResponseWriter, r *http.Request) {
	counts := map[string]int{}
	pages := map[string]bool{}
	for _, c := range f.comments {
		counts[c.Status]++
		pages[c.Page] = true
		if c.Private {
			counts["private"]++
		}
	}
	json.NewEncoder(w).Encode(map[string]int{
		"pending": counts["pending"], "approved": counts["approved"], "rejected": counts["rejected"],
		"private": counts["private"], "pages": len(pages),
	})
}

func (f *fake) log() []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	out := make([]string, len(f.requests))
	for i, r := range f.requests {
		out[i] = r.String()
	}
	return out
}

func (f *fake) recorded() []request {
	f.mu.Lock()
	defer f.mu.Unlock()
	return slices.Clone(f.requests)
}

func (f *fake) status(id string) string {
	f.mu.Lock()
	defer f.mu.Unlock()
	if i := f.find(id); i >= 0 {
		return f.comments[i].Status
	}
	return "missing"
}

func (f *fake) count(status string) int {
	f.mu.Lock()
	defer f.mu.Unlock()
	n := 0
	for _, c := range f.comments {
		if c.Status == status {
			n++
		}
	}
	return n
}

type result struct {
	stdout string
	stderr string
	code   int
}

// runApp executes one CLI invocation against an isolated environment: only
// the given variables exist and no user config directory is available.
func runApp(t *testing.T, env map[string]string, stdin string, args ...string) result {
	t.Helper()
	var stdout, stderr bytes.Buffer
	app := &App{
		Stdin:         strings.NewReader(stdin),
		Stdout:        &stdout,
		Stderr:        &stderr,
		Getenv:        func(key string) string { return env[key] },
		UserConfigDir: func() (string, error) { return "", errors.New("no user config dir in tests") },
		Now:           func() time.Time { return testNow },
		Loc:           time.UTC,
		Version:       "test",
	}
	res := result{code: app.Run(context.Background(), args)}
	res.stdout, res.stderr = stdout.String(), stderr.String()
	// No command may ever echo the token, whatever happens.
	if strings.Contains(res.stdout, adminToken) || strings.Contains(res.stderr, adminToken) {
		t.Errorf("token leaked by %v:\nstdout: %s\nstderr: %s", args, res.stdout, res.stderr)
	}
	return res
}

// run executes a command with the endpoint and token of this server set in
// the environment.
func (f *fake) run(t *testing.T, stdin string, args ...string) result {
	t.Helper()
	return runApp(t, f.env(), stdin, args...)
}

func (f *fake) env() map[string]string {
	return map[string]string{"CHIMEIN_ENDPOINT": f.srv.URL, "CHIMEIN_TOKEN": adminToken}
}

func assertContains(t *testing.T, label, got string, wants ...string) {
	t.Helper()
	for _, want := range wants {
		if !strings.Contains(got, want) {
			t.Errorf("%s does not contain %q:\n%s", label, want, got)
		}
	}
}

func assertRequests(t *testing.T, f *fake, want ...string) {
	t.Helper()
	got := f.log()
	if !slices.Equal(got, want) {
		t.Errorf("requests:\n  got  %q\n  want %q", got, want)
	}
}

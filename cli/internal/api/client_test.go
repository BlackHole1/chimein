package api

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

type recorded struct {
	method string
	path   string
	query  string
	auth   string
	agent  string
	accept string
}

// serve answers every request with the given status and body and records it.
func serve(t *testing.T, status int, body string) (*Client, *recorded) {
	t.Helper()
	got := &recorded{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		*got = recorded{
			method: r.Method,
			path:   r.URL.EscapedPath(),
			query:  r.URL.RawQuery,
			auth:   r.Header.Get("Authorization"),
			agent:  r.Header.Get("User-Agent"),
			accept: r.Header.Get("Accept"),
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		w.Write([]byte(body))
	}))
	t.Cleanup(srv.Close)
	return New(srv.URL, "s3cret", "1.2.3"), got
}

const commentJSON = `{"id":"k3j2","page":"/blog/hello/","parentId":null,"replyToId":null,"depth":0,"name":"Ann","email":null,"body":"hi","likes":3,"createdAt":1766280000000,"status":"pending","locale":"zh-CN","reviewedAt":null}`

func TestRequests(t *testing.T) {
	ctx := context.Background()
	tests := []struct {
		name      string
		body      string
		call      func(c *Client) error
		wantMeth  string
		wantPath  string
		wantQuery string
		wantAuth  string
	}{
		{
			name: "list with every filter",
			body: `{"comments":[],"total":0}`,
			call: func(c *Client) error {
				_, err := c.ListComments(ctx, ListParams{Status: "all", Page: "/blog/a b/", Private: true, Limit: 20, Offset: 40})
				return err
			},
			wantMeth: "GET", wantPath: "/admin/comments",
			wantQuery: "limit=20&offset=40&page=%2Fblog%2Fa+b%2F&private=1&status=all", wantAuth: "Bearer s3cret",
		},
		{
			name: "list sends only what is set",
			body: `{"comments":[],"total":0}`,
			call: func(c *Client) error {
				_, err := c.ListComments(ctx, ListParams{Status: "pending"})
				return err
			},
			wantMeth: "GET", wantPath: "/admin/comments", wantQuery: "status=pending", wantAuth: "Bearer s3cret",
		},
		{
			name:     "get",
			body:     `{"comment":` + commentJSON + `}`,
			call:     func(c *Client) error { _, err := c.GetComment(ctx, "k3j2"); return err },
			wantMeth: "GET", wantPath: "/admin/comments/k3j2", wantAuth: "Bearer s3cret",
		},
		{
			name:     "get escapes the id",
			body:     `{"comment":` + commentJSON + `}`,
			call:     func(c *Client) error { _, err := c.GetComment(ctx, "a/b c"); return err },
			wantMeth: "GET", wantPath: "/admin/comments/a%2Fb%20c", wantAuth: "Bearer s3cret",
		},
		{
			name:     "approve",
			body:     `{"comment":` + commentJSON + `}`,
			call:     func(c *Client) error { _, err := c.Approve(ctx, "k3j2"); return err },
			wantMeth: "POST", wantPath: "/admin/comments/k3j2/approve", wantAuth: "Bearer s3cret",
		},
		{
			name:     "reject",
			body:     `{"comment":` + commentJSON + `}`,
			call:     func(c *Client) error { _, err := c.Reject(ctx, "k3j2"); return err },
			wantMeth: "POST", wantPath: "/admin/comments/k3j2/reject", wantAuth: "Bearer s3cret",
		},
		{
			name:     "delete",
			body:     `{"deleted":2}`,
			call:     func(c *Client) error { _, err := c.Delete(ctx, "k3j2"); return err },
			wantMeth: "DELETE", wantPath: "/admin/comments/k3j2", wantAuth: "Bearer s3cret",
		},
		{
			name:     "stats",
			body:     `{"pending":1,"approved":20,"rejected":2,"pages":7}`,
			call:     func(c *Client) error { _, err := c.Stats(ctx); return err },
			wantMeth: "GET", wantPath: "/admin/stats", wantAuth: "Bearer s3cret",
		},
		{
			name:     "config",
			body:     `{"config":{"moderation":true}}`,
			call:     func(c *Client) error { _, err := c.Config(ctx); return err },
			wantMeth: "GET", wantPath: "/admin/config", wantAuth: "Bearer s3cret",
		},
		{
			name:     "export is public and has no query by default",
			body:     `{"config":{},"generatedAt":1,"pages":{}}`,
			call:     func(c *Client) error { _, err := c.Export(ctx, ExportParams{}); return err },
			wantMeth: "GET", wantPath: "/api/export", wantQuery: "", wantAuth: "",
		},
		{
			name: "export with options",
			body: `{"config":{},"generatedAt":1,"pages":{}}`,
			call: func(c *Client) error {
				_, err := c.Export(ctx, ExportParams{HTML: true, Locale: "zh-CN", Theme: "thread", Palette: "dracula"})
				return err
			},
			wantMeth: "GET", wantPath: "/api/export", wantQuery: "html=1&locale=zh-CN&palette=dracula&theme=thread", wantAuth: "",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			c, got := serve(t, http.StatusOK, tt.body)
			if err := tt.call(c); err != nil {
				t.Fatal(err)
			}
			if got.method != tt.wantMeth || got.path != tt.wantPath {
				t.Errorf("request = %s %s, want %s %s", got.method, got.path, tt.wantMeth, tt.wantPath)
			}
			if got.query != tt.wantQuery {
				t.Errorf("query = %q, want %q", got.query, tt.wantQuery)
			}
			if got.auth != tt.wantAuth {
				t.Errorf("Authorization = %q, want %q", got.auth, tt.wantAuth)
			}
			if got.agent != "chimein-cli/1.2.3" {
				t.Errorf("User-Agent = %q", got.agent)
			}
			if got.accept != "application/json" {
				t.Errorf("Accept = %q", got.accept)
			}
		})
	}
}

func TestDecoding(t *testing.T) {
	ctx := context.Background()

	c, _ := serve(t, http.StatusOK, `{"comments":[`+commentJSON+`],"total":12}`)
	list, err := c.ListComments(ctx, ListParams{})
	if err != nil {
		t.Fatal(err)
	}
	if list.Total != 12 || len(list.Comments) != 1 {
		t.Fatalf("list = %+v", list)
	}
	comment := list.Comments[0]
	if comment.ID != "k3j2" || comment.Page != "/blog/hello/" || comment.Likes != 3 ||
		comment.CreatedAt != 1766280000000 || comment.Status != "pending" {
		t.Errorf("comment = %+v", comment)
	}
	if comment.Name == nil || *comment.Name != "Ann" || comment.Locale == nil || *comment.Locale != "zh-CN" {
		t.Errorf("set nullable fields not decoded: %+v", comment)
	}
	if comment.Email != nil || comment.ParentID != nil || comment.ReplyToID != nil || comment.ReviewedAt != nil {
		t.Errorf("null fields must decode to nil: %+v", comment)
	}
	if !strings.Contains(string(list.Raw), `"total":12`) {
		t.Errorf("Raw = %s", list.Raw)
	}

	c, _ = serve(t, http.StatusOK, `{"deleted":3}`)
	if n, err := c.Delete(ctx, "x"); err != nil || n != 3 {
		t.Errorf("Delete = %d, %v", n, err)
	}

	c, _ = serve(t, http.StatusOK, `{"pending":1,"approved":20,"rejected":2,"pages":7}`)
	stats, err := c.Stats(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if stats.Pending != 1 || stats.Approved != 20 || stats.Rejected != 2 || stats.Pages != 7 {
		t.Errorf("stats = %+v", stats)
	}

	// The config object is opaque: key order and big numbers must survive.
	c, _ = serve(t, http.StatusOK, `{"config":{"z":1,"a":12345678901234567890}}`)
	cfg, err := c.Config(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if string(cfg.Config) != `{"z":1,"a":12345678901234567890}` {
		t.Errorf("config = %s", cfg.Config)
	}

	const export = "{\"generatedAt\":1766280000000,  \"pages\":{}}\n"
	c, _ = serve(t, http.StatusOK, export)
	raw, err := c.Export(ctx, ExportParams{})
	if err != nil {
		t.Fatal(err)
	}
	if string(raw) != export {
		t.Errorf("Export changed the body: %q", raw)
	}
}

func TestErrors(t *testing.T) {
	tests := []struct {
		name     string
		status   int
		body     string
		wantText string
		wantCode string
	}{
		{"error envelope", 401, `{"error":{"code":"unauthorized","message":"Invalid admin token"}}`, "Invalid admin token (unauthorized)", "unauthorized"},
		{"not found", 404, `{"error":{"code":"not_found","message":"Comment not found"}}`, "Comment not found (not_found)", "not_found"},
		{"code without message", 429, `{"error":{"code":"rate_limited"}}`, "HTTP 429 Too Many Requests (rate_limited)", "rate_limited"},
		{"html body", 502, `<html>Bad Gateway</html>`, "unexpected response: HTTP 502 Bad Gateway", ""},
		{"empty body", 500, ``, "unexpected response: HTTP 500 Internal Server Error", ""},
		{"json without envelope", 400, `{"oops":true}`, "unexpected response: HTTP 400 Bad Request", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			c, _ := serve(t, tt.status, tt.body)
			_, err := c.Stats(context.Background())
			var apiErr *Error
			if !errors.As(err, &apiErr) {
				t.Fatalf("err = %v, want *Error", err)
			}
			if apiErr.Error() != tt.wantText {
				t.Errorf("Error() = %q, want %q", apiErr.Error(), tt.wantText)
			}
			if apiErr.Status != tt.status || apiErr.Code != tt.wantCode {
				t.Errorf("status, code = %d, %q; want %d, %q", apiErr.Status, apiErr.Code, tt.status, tt.wantCode)
			}
		})
	}
}

func TestInvalidSuccessBody(t *testing.T) {
	ctx := context.Background()
	c, _ := serve(t, http.StatusOK, `<html>some landing page</html>`)
	if _, err := c.Stats(ctx); err == nil || !strings.Contains(err.Error(), "invalid response") {
		t.Errorf("Stats err = %v", err)
	}
	if _, err := c.Export(ctx, ExportParams{}); err == nil || !strings.Contains(err.Error(), "invalid response") {
		t.Errorf("Export err = %v", err)
	}
	c, _ = serve(t, http.StatusOK, `{}`)
	if _, err := c.Config(ctx); err == nil {
		t.Error("Config without a config object: want error")
	}
}

func TestEndpointPathPrefix(t *testing.T) {
	var path string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path = r.URL.Path
		w.Write([]byte(`{"pending":0,"approved":0,"rejected":0,"pages":0}`))
	}))
	defer srv.Close()
	if _, err := New(srv.URL+"/comments", "t", "dev").Stats(context.Background()); err != nil {
		t.Fatal(err)
	}
	if path != "/comments/admin/stats" {
		t.Errorf("path = %q, want the endpoint prefix kept", path)
	}
}

func TestConnectionErrorHidesToken(t *testing.T) {
	srv := httptest.NewServer(http.NotFoundHandler())
	srv.Close()
	_, err := New(srv.URL, "s3cret-token", "dev").Stats(context.Background())
	if err == nil {
		t.Fatal("want a connection error")
	}
	if strings.Contains(err.Error(), "s3cret-token") {
		t.Errorf("error leaks the token: %v", err)
	}
}

func TestTimeout(t *testing.T) {
	if got := New("http://localhost", "t", "dev").hc.Timeout; got != 30*time.Second {
		t.Errorf("timeout = %v, want 30s", got)
	}
}

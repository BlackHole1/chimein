// Package api is the HTTP client for the chimein Worker.
package api

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

const Timeout = 30 * time.Second

// Timestamps are Unix epoch milliseconds.
type Comment struct {
	ID         string  `json:"id"`
	Page       string  `json:"page"`
	ParentID   *string `json:"parentId"`
	ReplyToID  *string `json:"replyToId"`
	Depth      int     `json:"depth"`
	Name       *string `json:"name"`
	Email      *string `json:"email"`
	Body       string  `json:"body"`
	Likes      int     `json:"likes"`
	CreatedAt  int64   `json:"createdAt"`
	Status     string  `json:"status"`
	Locale     *string `json:"locale"`
	ReviewedAt *int64  `json:"reviewedAt"`
	// Private comments were sent to the site owner only and are never public.
	Private bool `json:"private,omitempty"`
	// Deleted comments were emptied by their author and stay for their replies.
	Deleted bool `json:"deleted,omitempty"`
}

// Each result keeps the response body as received so --json output can show
// fields this client does not know about.

type CommentList struct {
	Comments []Comment       `json:"comments"`
	Total    int             `json:"total"`
	Raw      json.RawMessage `json:"-"`
}

type CommentResult struct {
	Comment Comment         `json:"comment"`
	Raw     json.RawMessage `json:"-"`
}

type Stats struct {
	Pending  int             `json:"pending"`
	Approved int             `json:"approved"`
	Rejected int             `json:"rejected"`
	Private  int             `json:"private"`
	Pages    int             `json:"pages"`
	Raw      json.RawMessage `json:"-"`
}

type ServerConfig struct {
	Config json.RawMessage `json:"config"`
	Raw    json.RawMessage `json:"-"`
}

type ListParams struct {
	Status  string
	Page    string
	Private bool
	Limit   int
	Offset  int
}

type ExportParams struct {
	HTML    bool
	Locale  string
	Theme   string
	Palette string
}

type Error struct {
	Status  int
	Code    string
	Message string
}

func (e *Error) Error() string {
	if e.Code == "" {
		return e.Message
	}
	return fmt.Sprintf("%s (%s)", e.Message, e.Code)
}

type Client struct {
	endpoint  string
	token     string
	userAgent string
	hc        *http.Client
}

// New expects an endpoint already normalized by config.NormalizeEndpoint.
func New(endpoint, token, version string) *Client {
	return &Client{
		endpoint:  endpoint,
		token:     token,
		userAgent: "chimein-cli/" + version,
		hc:        &http.Client{Timeout: Timeout},
	}
}

func (c *Client) ListComments(ctx context.Context, p ListParams) (*CommentList, error) {
	q := url.Values{}
	if p.Status != "" {
		q.Set("status", p.Status)
	}
	if p.Page != "" {
		q.Set("page", p.Page)
	}
	if p.Private {
		q.Set("private", "1")
	}
	if p.Limit > 0 {
		q.Set("limit", strconv.Itoa(p.Limit))
	}
	if p.Offset > 0 {
		q.Set("offset", strconv.Itoa(p.Offset))
	}
	raw, err := c.do(ctx, http.MethodGet, "/admin/comments", q, true)
	if err != nil {
		return nil, err
	}
	out := &CommentList{Raw: raw}
	return out, decode(raw, out)
}

func (c *Client) GetComment(ctx context.Context, id string) (*CommentResult, error) {
	return c.comment(ctx, http.MethodGet, commentPath(id))
}

func (c *Client) Approve(ctx context.Context, id string) (*CommentResult, error) {
	return c.comment(ctx, http.MethodPost, commentPath(id)+"/approve")
}

func (c *Client) Reject(ctx context.Context, id string) (*CommentResult, error) {
	return c.comment(ctx, http.MethodPost, commentPath(id)+"/reject")
}

// Delete returns the number of rows removed, replies included.
func (c *Client) Delete(ctx context.Context, id string) (int, error) {
	raw, err := c.do(ctx, http.MethodDelete, commentPath(id), nil, true)
	if err != nil {
		return 0, err
	}
	var out struct {
		Deleted int `json:"deleted"`
	}
	return out.Deleted, decode(raw, &out)
}

func (c *Client) Stats(ctx context.Context) (*Stats, error) {
	raw, err := c.do(ctx, http.MethodGet, "/admin/stats", nil, true)
	if err != nil {
		return nil, err
	}
	out := &Stats{Raw: raw}
	return out, decode(raw, out)
}

func (c *Client) Config(ctx context.Context) (*ServerConfig, error) {
	raw, err := c.do(ctx, http.MethodGet, "/admin/config", nil, true)
	if err != nil {
		return nil, err
	}
	out := &ServerConfig{Raw: raw}
	if err := decode(raw, out); err != nil {
		return nil, err
	}
	if len(out.Config) == 0 {
		return nil, fmt.Errorf("invalid response from server: missing \"config\"")
	}
	return out, nil
}

// Export fetches the public export and returns the body untouched. It sends
// no Authorization header.
func (c *Client) Export(ctx context.Context, p ExportParams) ([]byte, error) {
	q := url.Values{}
	if p.HTML {
		q.Set("html", "1")
	}
	if p.Locale != "" {
		q.Set("locale", p.Locale)
	}
	if p.Theme != "" {
		q.Set("theme", p.Theme)
	}
	if p.Palette != "" {
		q.Set("palette", p.Palette)
	}
	raw, err := c.do(ctx, http.MethodGet, "/api/export", q, false)
	if err != nil {
		return nil, err
	}
	if !json.Valid(raw) {
		return nil, fmt.Errorf("invalid response from server: body is not JSON (is the endpoint correct?)")
	}
	return raw, nil
}

func (c *Client) comment(ctx context.Context, method, path string) (*CommentResult, error) {
	raw, err := c.do(ctx, method, path, nil, true)
	if err != nil {
		return nil, err
	}
	out := &CommentResult{Raw: raw}
	return out, decode(raw, out)
}

func commentPath(id string) string {
	return "/admin/comments/" + url.PathEscape(id)
}

func (c *Client) do(ctx context.Context, method, path string, query url.Values, auth bool) ([]byte, error) {
	// Concatenation rather than URL resolution keeps a path prefix in the
	// endpoint (https://example.com/comments) intact.
	target := c.endpoint + path
	if len(query) > 0 {
		target += "?" + query.Encode()
	}
	req, err := http.NewRequestWithContext(ctx, method, target, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", c.userAgent)
	if auth {
		req.Header.Set("Authorization", "Bearer "+c.token)
	}

	resp, err := c.hc.Do(req)
	if err != nil {
		return nil, fmt.Errorf("request failed: %w", err)
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("read response: %w", err)
	}
	if resp.StatusCode < 200 || resp.StatusCode > 299 {
		return nil, parseError(resp.StatusCode, body)
	}
	return body, nil
}

func parseError(status int, body []byte) *Error {
	var envelope struct {
		Error struct {
			Code    string `json:"code"`
			Message string `json:"message"`
		} `json:"error"`
	}
	httpStatus := strings.TrimSpace(fmt.Sprintf("HTTP %d %s", status, http.StatusText(status)))
	// Proxies and wrong endpoints answer with HTML or plain text, so the
	// envelope is optional.
	if json.Unmarshal(body, &envelope) != nil || (envelope.Error.Code == "" && envelope.Error.Message == "") {
		return &Error{Status: status, Message: "unexpected response: " + httpStatus}
	}
	message := envelope.Error.Message
	if message == "" {
		message = httpStatus
	}
	return &Error{Status: status, Code: envelope.Error.Code, Message: message}
}

func decode(raw []byte, v any) error {
	if err := json.Unmarshal(raw, v); err != nil {
		return fmt.Errorf("invalid response from server: %w (is the endpoint correct?)", err)
	}
	return nil
}

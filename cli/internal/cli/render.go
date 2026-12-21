package cli

import (
	"fmt"
	"io"
	"strings"
	"time"
	"unicode"

	"github.com/BlackHole1/chimein/cli/internal/api"
)

const (
	bodyIndent   = "    "
	bodyWidth    = 80 - len(bodyIndent)
	bodyMaxRunes = 600
	timeLayout   = "2006-01-02 15:04"
)

type palette struct{ enabled bool }

func (p palette) paint(code, s string) string {
	if !p.enabled || s == "" {
		return s
	}
	return "\x1b[" + code + "m" + s + "\x1b[0m"
}

func (p palette) dim(s string) string    { return p.paint("2", s) }
func (p palette) green(s string) string  { return p.paint("32", s) }
func (p palette) yellow(s string) string { return p.paint("33", s) }
func (p palette) red(s string) string    { return p.paint("31", s) }

func (p palette) status(status, text string) string {
	switch status {
	case "pending":
		return p.yellow(text)
	case "approved":
		return p.green(text)
	case "rejected":
		return p.red(text)
	}
	return text
}

func (a *App) palette() palette { return palette{enabled: a.Color} }

func (a *App) writeComment(w io.Writer, c api.Comment, full bool) {
	p := a.palette()
	status := clean(c.Status)
	// Padding is applied before coloring so escape codes do not count as width.
	fmt.Fprintf(w, "%s  %s  %s\n",
		p.status(c.Status, fmt.Sprintf("%-8s", status)), clean(c.ID), p.dim(a.when(c.CreatedAt)))

	meta := []string{clean(c.Page), author(c)}
	if c.Likes > 0 {
		meta = append(meta, plural(c.Likes, "like"))
	}
	if c.ParentID != nil {
		meta = append(meta, fmt.Sprintf("reply (depth %d)", c.Depth))
	}
	if c.Private {
		meta = append(meta, p.yellow("private"))
	}
	fmt.Fprintln(w, strings.Join(meta, "  "))

	if c.Deleted {
		writeBody(w, deletedNote)
		return
	}
	body := cleanBody(c.Body)
	if !full {
		body = truncate(body, bodyMaxRunes)
	}
	writeBody(w, body)
}

// A comment its author deleted has no text left. It is kept because it has replies.
const deletedNote = "(deleted by its author, kept for its replies)"

func writeBody(w io.Writer, body string) {
	for _, line := range wrap(body, bodyWidth) {
		if line == "" {
			fmt.Fprintln(w)
			continue
		}
		fmt.Fprintf(w, "%s%s\n", bodyIndent, line)
	}
}

func (a *App) writeDetail(w io.Writer, c api.Comment) {
	p := a.palette()
	field := func(label, value string) {
		fmt.Fprintf(w, "%s %s\n", p.dim(fmt.Sprintf("%-9s", label+":")), value)
	}
	field("id", clean(c.ID))
	field("status", p.status(c.Status, clean(c.Status)))
	field("page", clean(c.Page))
	field("author", author(c))
	field("created", a.when(c.CreatedAt))
	if c.ReviewedAt != nil {
		field("reviewed", a.when(*c.ReviewedAt))
	} else {
		field("reviewed", "never")
	}
	field("likes", fmt.Sprint(c.Likes))
	if c.Locale != nil {
		field("locale", clean(*c.Locale))
	}
	if c.ParentID != nil {
		field("parent", clean(*c.ParentID))
	}
	if c.ReplyToID != nil {
		field("reply to", clean(*c.ReplyToID))
	}
	field("depth", fmt.Sprint(c.Depth))
	if c.Private {
		field("visible", "to you only, never published")
	}
	fmt.Fprintln(w)
	if c.Deleted {
		writeBody(w, deletedNote)
		return
	}
	writeBody(w, cleanBody(c.Body))
}

func author(c api.Comment) string {
	name := "Anonymous"
	if c.Name != nil && strings.TrimSpace(*c.Name) != "" {
		name = clean(*c.Name)
	}
	if c.Email != nil && *c.Email != "" {
		name += " <" + clean(*c.Email) + ">"
	}
	return name
}

func firstLine(body string) string {
	for _, line := range strings.Split(cleanBody(body), "\n") {
		if line = strings.TrimSpace(line); line != "" {
			return truncate(line, 60)
		}
	}
	return "(empty)"
}

func (a *App) when(ms int64) string {
	t := time.UnixMilli(ms)
	return fmt.Sprintf("%s (%s)", relativeAge(a.Now(), t), t.In(a.Loc).Format(timeLayout))
}

func relativeAge(now, t time.Time) string {
	d := now.Sub(t)
	switch {
	case d < time.Minute:
		// Also covers timestamps slightly in the future from clock skew.
		return "just now"
	case d < time.Hour:
		return fmt.Sprintf("%dm ago", int(d/time.Minute))
	case d < 24*time.Hour:
		return fmt.Sprintf("%dh ago", int(d/time.Hour))
	case d < 30*24*time.Hour:
		return fmt.Sprintf("%dd ago", int(d/(24*time.Hour)))
	case d < 365*24*time.Hour:
		return fmt.Sprintf("%dmo ago", int(d/(30*24*time.Hour)))
	default:
		return fmt.Sprintf("%dy ago", int(d/(365*24*time.Hour)))
	}
}

// Comment fields are written by anonymous visitors. Printing their control
// characters raw would let a comment move the cursor, recolor or rewrite what
// the moderator sees, so they are shown as visible escapes instead.

func clean(s string) string { return escapeControl(s, false) }

func cleanBody(s string) string {
	s = strings.ReplaceAll(s, "\r\n", "\n")
	return strings.TrimRight(escapeControl(s, true), "\n ")
}

func escapeControl(s string, multiline bool) string {
	var b strings.Builder
	for _, r := range s {
		switch {
		case multiline && r == '\n':
			b.WriteRune(r)
		case multiline && r == '\t':
			b.WriteString("    ")
		case unicode.IsControl(r) || isBidiControl(r):
			fmt.Fprintf(&b, "\\u%04x", r)
		default:
			b.WriteRune(r)
		}
	}
	return b.String()
}

// Bidirectional overrides can make text render in a different order than it
// is stored, which hides what a comment really says.
func isBidiControl(r rune) bool {
	return (r >= 0x202A && r <= 0x202E) || (r >= 0x2066 && r <= 0x2069)
}

func truncate(s string, maxRunes int) string {
	runes := []rune(s)
	if len(runes) <= maxRunes {
		return s
	}
	return strings.TrimRight(string(runes[:maxRunes]), " \n") + "..."
}

func wrap(text string, width int) []string {
	var lines []string
	for _, paragraph := range strings.Split(text, "\n") {
		// A line that already fits is kept as written: its indentation and
		// spacing may carry meaning (code, lists, quoted text).
		if paragraph = strings.TrimRight(paragraph, " "); displayWidth(paragraph) <= width {
			lines = append(lines, paragraph)
			continue
		}
		words := strings.Fields(paragraph)
		if len(words) == 0 {
			lines = append(lines, "")
			continue
		}
		current, currentWidth := "", 0
		for _, word := range words {
			w := displayWidth(word)
			if currentWidth > 0 && currentWidth+1+w <= width {
				current += " " + word
				currentWidth += 1 + w
				continue
			}
			if currentWidth > 0 {
				lines = append(lines, current)
			}
			// CJK prose has no spaces to break at, so it is cut at the column
			// limit. Other overlong words are mostly URLs, which stay whole so
			// they can still be copied; the terminal soft-wraps them.
			for w > width && hasWide(word) {
				head, rest := splitAtWidth(word, width)
				lines = append(lines, head)
				word, w = rest, displayWidth(rest)
			}
			current, currentWidth = word, w
		}
		lines = append(lines, current)
	}
	return lines
}

func splitAtWidth(s string, width int) (head, rest string) {
	used := 0
	for i, r := range s {
		w := runeWidth(r)
		if used+w > width && i > 0 {
			return s[:i], s[i:]
		}
		used += w
	}
	return s, ""
}

func hasWide(s string) bool {
	for _, r := range s {
		if runeWidth(r) > 1 {
			return true
		}
	}
	return false
}

func displayWidth(s string) int {
	total := 0
	for _, r := range s {
		total += runeWidth(r)
	}
	return total
}

// runeWidth approximates terminal cell width: East Asian wide and fullwidth
// characters take two columns. The standard library has no width tables, so
// only the common blocks are covered.
func runeWidth(r rune) int {
	switch {
	case r >= 0x1100 && r <= 0x115F,
		r >= 0x2E80 && r <= 0xA4CF,
		r >= 0xAC00 && r <= 0xD7A3,
		r >= 0xF900 && r <= 0xFAFF,
		r >= 0xFE30 && r <= 0xFE4F,
		r >= 0xFF00 && r <= 0xFF60,
		r >= 0xFFE0 && r <= 0xFFE6,
		r >= 0x1F300 && r <= 0x1FAFF,
		r >= 0x20000 && r <= 0x3FFFD:
		return 2
	}
	return 1
}

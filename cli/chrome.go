package main

import (
	"fmt"
	"image/color"
	"strings"

	"charm.land/lipgloss/v2"
	"github.com/charmbracelet/x/ansi"
)

func tone(name string) (fg, bg color.Color) {
	switch name {
	case "bad", "alert", "error", "failed":
		return signal, alertBg
	case "warn", "caution":
		return warn, warnBg
	case "live", "busy", "running", "deploying":
		return live, liveBg
	case "good", "positive", "done":
		return ok, okBg
	}
	return muted, selBg
}

func pill(text, name string) string {
	fg, bg := tone(name)
	return lipgloss.NewStyle().Foreground(fg).Background(bg).Padding(0, 1).Render(text)
}

func bgSeq(c color.Color) string {
	r, g, b, _ := c.RGBA()
	return fmt.Sprintf("\x1b[48;2;%d;%d;%dm", r>>8, g>>8, b>>8)
}

func fgSeq(c color.Color) string {
	r, g, b, _ := c.RGBA()
	return fmt.Sprintf("\x1b[38;2;%d;%d;%dm", r>>8, g>>8, b>>8)
}

func fit(s string, width int) string {
	if width <= 0 {
		return ""
	}
	if lipgloss.Width(s) > width {
		s = ansi.Truncate(s, width, "…")
	}
	return s + pad(width-lipgloss.Width(s))
}

func pad(n int) string {
	if n <= 0 {
		return ""
	}
	return strings.Repeat("\u00a0", n)
}

func highlight(s string, width int, bg color.Color) string {
	s = fit(s, width)
	on := bgSeq(bg)
	s = strings.ReplaceAll(s, "\x1b[m", "\x1b[m"+on)
	s = strings.ReplaceAll(s, "\x1b[0m", "\x1b[0m"+on)
	return on + s + "\x1b[m"
}

func selRow(selected bool, text string, width int) string {
	if selected {
		return highlight(lipgloss.NewStyle().Foreground(liveBar).Render("▍")+text, width, selBg)
	}
	return " " + text
}

type col struct {
	width int
	right bool
}

func cells(cols []col, values ...string) string {
	out := make([]string, len(values))
	for i, v := range values {
		c := cols[min(i, len(cols)-1)]
		v = fit(v, c.width)
		if c.right {
			v = strings.TrimRight(v, " ")
			v = strings.Repeat(" ", max(0, c.width-lipgloss.Width(v))) + v
		}
		out[i] = v
	}
	return strings.Join(out, "  ")
}

func flex(total int, fixed ...col) []col {
	used := 0
	for _, c := range fixed {
		used += c.width + 2
	}
	return append([]col{{width: max(8, total-used)}}, fixed...)
}

func thead(cols []col, names ...string) string {
	styled := make([]string, len(names))
	for i, n := range names {
		styled[i] = faintStyle.Render(n)
	}
	return " " + cells(cols, styled...)
}

func edge(left, fill, right string, items []string, width int, c color.Color) string {
	paint := lipgloss.NewStyle().Foreground(c)
	head := paint.Render(left + fill)
	tail := paint.Render(right)
	room := width - lipgloss.Width(head) - lipgloss.Width(tail)
	mid := ""
	for i, it := range items {
		if it == "" {
			continue
		}
		piece := " " + it + " "
		if i > 0 && mid != "" {
			piece = paint.Render(fill) + piece
		}
		if lipgloss.Width(mid+piece) > room-1 {
			break
		}
		mid += piece
	}
	return head + mid + paint.Render(strings.Repeat(fill, max(0, room-lipgloss.Width(mid)))) + tail
}

type box struct {
	title  string
	tags   []string
	foot   []string
	body   string
	width  int
	height int
	active bool
}

func (b box) render() string {
	c := rule
	title := mutedStyle.Render(b.title)
	if b.active {
		c = ring
		title = lipgloss.NewStyle().Foreground(live).Bold(true).Render(b.title)
	}
	top := edge("╭", "─", "╮", append([]string{title}, b.tags...), b.width, c)
	bottom := edge("╰", "─", "╯", b.foot, b.width, c)
	side := lipgloss.NewStyle().Foreground(c).Render("│")
	inner := b.width - 4
	lines := strings.Split(b.body, "\n")
	rows := make([]string, 0, b.height)
	for i := range max(0, b.height-2) {
		line := ""
		if i < len(lines) {
			line = lines[i]
		}
		rows = append(rows, side+" "+fit(line, inner)+" "+side)
	}
	return strings.Join(append(append([]string{top}, rows...), bottom), "\n")
}

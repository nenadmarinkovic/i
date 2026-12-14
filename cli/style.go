package main

import (
	"fmt"
	"image/color"
	"os"
	"strings"
	"time"

	"charm.land/huh/v2"
	"charm.land/lipgloss/v2"
	"github.com/charmbracelet/x/term"
)

var (
	interactive = term.IsTerminal(os.Stdout.Fd()) && term.IsTerminal(os.Stdin.Fd())
	dark        = interactive && lipgloss.HasDarkBackground(os.Stdin, os.Stdout)
	pick        = lipgloss.LightDark(dark)

	ink      = pick(lipgloss.Color("#0b1020"), lipgloss.Color("#eef0f5"))
	muted    = pick(lipgloss.Color("#5b5e69"), lipgloss.Color("#a0a5b1"))
	faint    = pick(lipgloss.Color("#6b6f7c"), lipgloss.Color("#7d828f"))
	rule     = pick(lipgloss.Color("#d6dee2"), lipgloss.Color("#262a33"))
	ring     = pick(lipgloss.Color("#9fb0ba"), lipgloss.Color("#50566a"))
	selBg    = pick(lipgloss.Color("#dadde0"), lipgloss.Color("#23252a"))
	signal   = pick(lipgloss.Color("#b93d0a"), lipgloss.Color("#ff8a4c"))
	alertBar = pick(lipgloss.Color("#ff5e00"), lipgloss.Color("#ff6a1a"))
	alertBg  = pick(lipgloss.Color("#f1dcd1"), lipgloss.Color("#361d13"))
	live     = pick(lipgloss.Color("#115bcd"), lipgloss.Color("#7bb7ff"))
	liveBar  = pick(lipgloss.Color("#297cef"), lipgloss.Color("#5097ff"))
	liveBg   = pick(lipgloss.Color("#d3e1f2"), lipgloss.Color("#17253c"))
	ok       = pick(lipgloss.Color("#0b7643"), lipgloss.Color("#66d592"))
	okBar    = pick(lipgloss.Color("#29ac68"), lipgloss.Color("#35c177"))
	okBg     = pick(lipgloss.Color("#d3e7e0"), lipgloss.Color("#122d23"))
	sky      = live

	titleStyle   = lipgloss.NewStyle().Bold(true).Foreground(ink)
	headStyle    = lipgloss.NewStyle().Bold(true).Foreground(ink)
	signalStyle  = lipgloss.NewStyle().Foreground(signal)
	liveStyle    = lipgloss.NewStyle().Foreground(live)
	mutedStyle   = lipgloss.NewStyle().Foreground(muted)
	signalHead   = headStyle.Foreground(signal)
	faintStyle   = lipgloss.NewStyle().Foreground(faint)
	textStyle    = lipgloss.NewStyle().Foreground(ink)
	summaryStyle = lipgloss.NewStyle().Foreground(ink).Italic(true).PaddingLeft(2).Width(74)
	okStyle      = lipgloss.NewStyle().Foreground(ok)
	skyStyle     = lipgloss.NewStyle().Foreground(sky)
	doneStyle    = lipgloss.NewStyle().Foreground(faint).Strikethrough(true)
	errorStyle   = lipgloss.NewStyle().Foreground(signal).Bold(true)
	projectStyle = lipgloss.NewStyle().Foreground(faint).Italic(true)
)

func formTheme() huh.Theme {
	return huh.ThemeFunc(func(isDark bool) *huh.Styles {
		s := huh.ThemeBase(isDark)
		accent := lipgloss.LightDark(isDark)(lipgloss.Color("#115bcd"), lipgloss.Color("#7bb7ff"))
		s.Focused.Title = s.Focused.Title.Foreground(accent).Bold(true)
		s.Focused.SelectSelector = s.Focused.SelectSelector.Foreground(accent)
		s.Focused.MultiSelectSelector = s.Focused.MultiSelectSelector.Foreground(accent)
		s.Focused.SelectedPrefix = s.Focused.SelectedPrefix.Foreground(accent)
		s.Focused.SelectedOption = s.Focused.SelectedOption.Foreground(accent)
		s.Focused.FocusedButton = s.Focused.FocusedButton.Background(accent)
		s.Focused.TextInput.Cursor = s.Focused.TextInput.Cursor.Foreground(accent)
		s.Focused.TextInput.Prompt = s.Focused.TextInput.Prompt.Foreground(accent)
		return s
	})
}

func say(parts ...string) {
	lipgloss.Println(strings.Join(parts, ""))
}

func success(format string, args ...any) {
	say(okStyle.Render("✓ "), textStyle.Render(fmt.Sprintf(format, args...)))
}

func failure(err error) {
	lipgloss.Fprintln(os.Stderr, errorStyle.Render("✗ ")+textStyle.Render(err.Error()))
}

func duration(minutes int) string {
	if minutes < 60 {
		return fmt.Sprintf("%d min", minutes)
	}
	if minutes%60 == 0 {
		return fmt.Sprintf("%d h", minutes/60)
	}
	return fmt.Sprintf("%d h %d min", minutes/60, minutes%60)
}

func ago(stamp string) string {
	t, err := time.Parse(time.RFC3339, stamp)
	if err != nil {
		return ""
	}
	d := time.Since(t)
	switch {
	case d < time.Minute:
		return "just now"
	case d < time.Hour:
		return fmt.Sprintf("%d min ago", int(d.Minutes()))
	case d < 24*time.Hour:
		return fmt.Sprintf("%d h ago", int(d.Hours()))
	case d < 48*time.Hour:
		return "yesterday"
	case d < 30*24*time.Hour:
		return fmt.Sprintf("%d days ago", int(d.Hours()/24))
	}
	return t.Local().Format("2 Jan 2006")
}

func bar(value, max, width int, fill color.Color) string {
	if max <= 0 {
		return ""
	}
	filled := min(width, value*width/max)
	return lipgloss.NewStyle().Foreground(fill).Render(strings.Repeat("━", filled)) +
		lipgloss.NewStyle().Foreground(rule).Render(strings.Repeat("━", width-filled))
}

func truncate(text string, width int) string {
	runes := []rune(text)
	if len(runes) <= width {
		return text
	}
	return string(runes[:width-1]) + "…"
}

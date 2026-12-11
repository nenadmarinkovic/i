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

	signal = pick(lipgloss.Color("#b93d0a"), lipgloss.Color("#ff5e00"))
	ink    = pick(lipgloss.Color("#1f1a24"), lipgloss.Color("#ededed"))
	faint  = pick(lipgloss.Color("#6e6573"), lipgloss.Color("#8a8a8a"))
	ok     = pick(lipgloss.Color("#2f7d4f"), lipgloss.Color("#5fd38d"))
	sky    = pick(lipgloss.Color("#0369a1"), lipgloss.Color("#38bdf8"))
	rule   = pick(lipgloss.Color("#d9d4cc"), lipgloss.Color("#3a3a3a"))

	titleStyle   = lipgloss.NewStyle().Bold(true).Foreground(ink)
	headStyle    = lipgloss.NewStyle().Bold(true).Foreground(ink)
	signalStyle  = lipgloss.NewStyle().Foreground(signal)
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
		accent := lipgloss.LightDark(isDark)(lipgloss.Color("#b93d0a"), lipgloss.Color("#ff5e00"))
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

package main

import (
	"errors"
	"fmt"
	"slices"
	"strconv"
	"time"

	"charm.land/bubbles/v2/progress"
	tea "charm.land/bubbletea/v2"
	"charm.land/huh/v2"
	"github.com/spf13/cobra"
)

func remaining(r *Running) time.Duration {
	return max(0, time.Until(r.End)).Round(time.Second)
}

func clock(d time.Duration) string {
	m := int(d.Minutes())
	s := int(d.Seconds()) % 60
	if m >= 60 {
		return fmt.Sprintf("%d:%02d:%02d", m/60, m%60, s)
	}
	return fmt.Sprintf("%02d:%02d", m, s)
}

func macLine(f Focus) string {
	if f.MacSeen == nil {
		return faintStyle.Render("Mac never connected")
	}
	if time.Since(*f.MacSeen) < time.Minute {
		return okStyle.Render("●") + faintStyle.Render(" Mac connected")
	}
	return faintStyle.Render("○ Mac last seen " + ago(f.MacSeen.Format(time.RFC3339)))
}

func printFocus(f Focus) {
	say()
	if f.Running != nil {
		total := f.Running.End.Sub(f.Running.Start)
		done := total - remaining(f.Running)
		say("  " + signalStyle.Bold(true).Render("Focusing") + faintStyle.Render(fmt.Sprintf("  %d min session", f.Running.PlannedMinutes)))
		say("  " + titleStyle.Render(clock(remaining(f.Running))) + faintStyle.Render(" left  ") + bar(int(done.Seconds()), int(total.Seconds()), 30, signal))
	} else {
		say("  " + titleStyle.Render("Not focusing") + faintStyle.Render("  start with `i focus 25`"))
	}
	say()
	today := "  " + textStyle.Render("Today ") + titleStyle.Render(duration(f.TodayMinutes))
	if f.GoalMinutes != nil {
		today += faintStyle.Render(" of "+duration(*f.GoalMinutes)) + "  " + bar(f.TodayMinutes, *f.GoalMinutes, 20, ok)
	}
	say(today)
	if f.Streak > 1 {
		say("  " + faintStyle.Render(fmt.Sprintf("%d-day streak", f.Streak)))
	}
	if f.Pending != nil {
		say("  " + skyStyle.Render("Waiting for the Mac to "+*f.Pending+" focus"))
	}
	say("  " + macLine(f))
	say()
}

type tick time.Time

type watch struct {
	running Running
	bar     progress.Model
	quit    bool
}

func (w watch) Init() tea.Cmd {
	return tea.Tick(time.Second, func(t time.Time) tea.Msg { return tick(t) })
}

func (w watch) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.KeyPressMsg:
		switch msg.String() {
		case "q", "esc", "ctrl+c":
			w.quit = true
			return w, tea.Quit
		}
	case tick:
		if remaining(&w.running) <= 0 {
			return w, tea.Quit
		}
		return w, w.Init()
	}
	return w, nil
}

func (w watch) View() tea.View {
	if w.quit {
		return tea.NewView("")
	}
	total := w.running.End.Sub(w.running.Start).Seconds()
	left := remaining(&w.running)
	if left <= 0 {
		return tea.NewView("\n  " + okStyle.Bold(true).Render("Focus done") + faintStyle.Render(fmt.Sprintf("  %d min", w.running.PlannedMinutes)) + "\n\n")
	}
	done := (total - left.Seconds()) / total
	return tea.NewView("\n  " + signalStyle.Bold(true).Render("Focusing") + "  " + titleStyle.Render(clock(left)) + faintStyle.Render(" left") +
		"\n\n  " + w.bar.ViewAs(done) +
		"\n\n  " + faintStyle.Render(fmt.Sprintf("ends %s · q to close", w.running.End.Local().Format("15:04"))) + "\n")
}

func watchFocus(r Running) error {
	bar := progress.New(progress.WithColors(signal), progress.WithWidth(40), progress.WithoutPercentage())
	_, err := tea.NewProgram(watch{running: r, bar: bar}).Run()
	return err
}

func startFocus(minutes int) error {
	c, err := newClient()
	if err != nil {
		return err
	}
	f, err := c.StartFocus(minutes)
	if err != nil {
		return err
	}
	if jsonOutput {
		return printJSON(f)
	}
	success("Starting %d min focus", minutes)
	say("  " + macLine(f) + faintStyle.Render(" · it picks this up within 15 seconds"))
	return nil
}

func stopFocus() error {
	c, err := newClient()
	if err != nil {
		return err
	}
	f, err := c.StopFocus()
	if err != nil {
		return err
	}
	if jsonOutput {
		return printJSON(f)
	}
	success("Stopping focus")
	say("  " + macLine(f) + faintStyle.Render(" · it picks this up within 15 seconds"))
	return nil
}

var lengths = []int{25, 50, 120}

func parseLength(arg string) (int, error) {
	minutes, err := strconv.Atoi(arg)
	if err != nil || !slices.Contains(lengths, minutes) {
		return 0, fmt.Errorf("focus can be 25, 50 or 120 minutes, not %q", arg)
	}
	return minutes, nil
}

func askLength() (int, error) {
	if !interactive {
		return 0, errors.New("say how long: 25, 50 or 120")
	}
	minutes := 25
	err := huh.NewForm(huh.NewGroup(huh.NewSelect[int]().Title("Focus for").Options(
		huh.NewOption("25 min", 25), huh.NewOption("50 min", 50), huh.NewOption("2 h", 120),
	).Value(&minutes))).WithTheme(formTheme()).Run()
	return minutes, err
}

func focusCmd() *cobra.Command {
	var live bool
	cmd := &cobra.Command{
		Use:     "focus [25|50|120]",
		Aliases: []string{"f"},
		Short:   "Show focus time, or start a session of that many minutes",
		Example: "  i focus\n  i focus 25\n  i focus -w\n  i focus stop",
		Args:    cobra.MaximumNArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			if len(args) == 1 {
				minutes, err := parseLength(args[0])
				if err != nil {
					return err
				}
				return startFocus(minutes)
			}
			c, err := newClient()
			if err != nil {
				return err
			}
			if jsonOutput {
				return printRaw(c, "/focus")
			}
			f, err := c.Focus()
			if err != nil {
				return err
			}
			if live && f.Running != nil && interactive {
				return watchFocus(*f.Running)
			}
			printFocus(f)
			return nil
		},
	}
	cmd.Flags().BoolVarP(&live, "watch", "w", false, "show a live countdown while a session runs")

	start := &cobra.Command{
		Use:   "start [25|50|120]",
		Short: "Start focus on your Mac",
		Args:  cobra.MaximumNArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			var minutes int
			var err error
			if len(args) == 1 {
				minutes, err = parseLength(args[0])
			} else {
				minutes, err = askLength()
			}
			if err != nil {
				return err
			}
			return startFocus(minutes)
		},
	}
	stop := &cobra.Command{
		Use:   "stop",
		Short: "Stop focus on your Mac",
		Args:  cobra.NoArgs,
		RunE:  func(cmd *cobra.Command, args []string) error { return stopFocus() },
	}
	cmd.AddCommand(start, stop)
	return cmd
}

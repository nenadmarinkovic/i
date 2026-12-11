package main

import (
	"fmt"
	"math"
	"time"

	"github.com/spf13/cobra"
)

func todayCmd() *cobra.Command {
	return &cobra.Command{
		Use:     "today",
		Aliases: []string{"day"},
		Short:   "Your day: weather, what's due and focus",
		Args:    cobra.NoArgs,
		RunE:    runToday,
	}
}

func runToday(cmd *cobra.Command, args []string) error {
	c, err := newClient()
	if err != nil {
		return err
	}
	if jsonOutput {
		return printRaw(c, "/today")
	}
	d, err := c.Today()
	if err != nil {
		return err
	}
	date, _ := time.Parse("2006-01-02", d.Date)
	say()
	head := "  " + titleStyle.Render(date.Format("Monday, 2 January"))
	if w := d.Weather; w != nil {
		head += faintStyle.Render(fmt.Sprintf("   %s %d°  ↑%d° ↓%d°", w.Condition, int(math.Round(w.Temperature)), int(math.Round(w.High)), int(math.Round(w.Low))))
		if w.RainChance >= 30 {
			head += skyStyle.Render(fmt.Sprintf("  rain %d%%", int(w.RainChance)))
		}
	}
	say(head)
	if d.Summary != "" {
		say()
		say(summaryStyle.Render(d.Summary))
	}
	if len(d.Tasks) == 0 {
		say()
		say("  " + faintStyle.Render("Nothing due today."))
		say()
	} else {
		printTasks(d.Tasks, false)
	}
	f := d.Focus
	line := "  " + textStyle.Render("Focus ") + titleStyle.Render(duration(f.TodayMinutes))
	if f.GoalMinutes != nil {
		line += faintStyle.Render(" of "+duration(*f.GoalMinutes)) + "  " + bar(f.TodayMinutes, *f.GoalMinutes, 20, ok)
	}
	if f.Running != nil {
		line += "  " + signalStyle.Render("● "+clock(remaining(f.Running))+" left")
	}
	say(line)
	say()
	return nil
}

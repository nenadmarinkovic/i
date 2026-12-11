package main

import (
	"errors"
	"fmt"
	"strings"

	"charm.land/huh/v2"
	"charm.land/lipgloss/v2"
	"github.com/spf13/cobra"
)

var groups = []struct{ key, title string }{
	{"overdue", "Overdue"},
	{"today", "Today"},
	{"tomorrow", "Tomorrow"},
	{"later", "Later"},
	{"anytime", "Anytime"},
	{"done", "Done today"},
}

func priorityTag(p int) string {
	switch p {
	case 3:
		return signalStyle.Render("high")
	case 2:
		return textStyle.Render("med")
	case 1:
		return skyStyle.Render("low")
	}
	return ""
}

func whenTag(t Task) string {
	if t.When == nil {
		return ""
	}
	label := *t.When
	if t.Group == "today" {
		label = strings.TrimSpace(strings.TrimPrefix(label, "Today"))
	}
	if t.Group == "tomorrow" {
		label = strings.TrimSpace(strings.TrimPrefix(label, "Tomorrow"))
	}
	if t.Repeat != nil {
		label = strings.TrimSpace(label + " ↻ " + *t.Repeat)
	}
	if t.Group == "overdue" {
		return signalStyle.Render(label)
	}
	return faintStyle.Render(label)
}

func taskLine(t Task, width int) string {
	mark, text := faintStyle.Render("○"), textStyle.Render(t.Text)
	if t.Done {
		mark, text = okStyle.Render("●"), doneStyle.Render(t.Text)
	}
	meta := []string{}
	for _, part := range []string{whenTag(t), priorityTag(t.Priority)} {
		if part != "" {
			meta = append(meta, part)
		}
	}
	if t.Project != nil {
		meta = append(meta, projectStyle.Render("#"+strings.ReplaceAll(*t.Project, " ", "-")))
	}
	name := lipgloss.NewStyle().Width(width).Render(text)
	return strings.TrimRight("    "+mark+" "+name+"  "+strings.Join(meta, "  "), " ")
}

func printTasks(tasks []Task, showDone bool) {
	width := 0
	for _, t := range tasks {
		width = max(width, lipgloss.Width(t.Text))
	}
	width = min(width, 48)
	shown := 0
	for _, g := range groups {
		if g.key == "done" && !showDone {
			continue
		}
		var rows []string
		for _, t := range tasks {
			if t.Group == g.key {
				rows = append(rows, taskLine(Task{
					ID: t.ID, Text: truncate(t.Text, 48), Day: t.Day, Time: t.Time, Repeat: t.Repeat,
					Priority: t.Priority, Project: t.Project, Done: t.Done, Group: t.Group, When: t.When,
				}, width))
			}
		}
		if len(rows) == 0 {
			continue
		}
		head := headStyle
		if g.key == "overdue" {
			head = signalHead
		}
		say()
		say("  " + head.Render(g.title) + faintStyle.Render(fmt.Sprintf("  %d", len(rows))))
		for _, row := range rows {
			say(row)
		}
		shown += len(rows)
	}
	if shown == 0 {
		say()
		say("  " + faintStyle.Render("Nothing to do. Add one with `i tasks add …`"))
	}
	say()
}

func match(tasks []Task, query string, done bool) []Task {
	q := strings.ToLower(strings.TrimSpace(query))
	var out []Task
	for _, t := range tasks {
		if t.Done != done {
			continue
		}
		if q == "" || strings.HasPrefix(t.ID, q) || strings.Contains(strings.ToLower(t.Text), q) {
			out = append(out, t)
		}
	}
	return out
}

func choose(tasks []Task, query, title string, done bool) ([]Task, error) {
	found := match(tasks, query, done)
	if len(found) == 0 {
		if query == "" {
			return nil, errors.New("no tasks to choose from")
		}
		return nil, fmt.Errorf("no task matches %q", query)
	}
	if len(found) == 1 && query != "" {
		return found, nil
	}
	if !interactive {
		return nil, fmt.Errorf("%d tasks match %q; be more specific", len(found), query)
	}
	options := make([]huh.Option[string], 0, len(found))
	for _, t := range found {
		label := t.Text
		if t.When != nil {
			label += "  " + faintStyle.Render(*t.When)
		}
		options = append(options, huh.NewOption(label, t.ID))
	}
	var picked []string
	err := huh.NewForm(huh.NewGroup(
		huh.NewMultiSelect[string]().Title(title).Options(options...).Value(&picked).Height(min(len(options)+4, 16)),
	)).WithTheme(formTheme()).Run()
	if err != nil {
		return nil, err
	}
	var out []Task
	for _, t := range found {
		for _, id := range picked {
			if t.ID == id {
				out = append(out, t)
			}
		}
	}
	return out, nil
}

func tasksCmd() *cobra.Command {
	var showDone bool
	cmd := &cobra.Command{
		Use:     "tasks",
		Aliases: []string{"task", "t"},
		Short:   "List your tasks",
		Args:    cobra.NoArgs,
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := newClient()
			if err != nil {
				return err
			}
			if jsonOutput {
				return printRaw(c, "/tasks")
			}
			tasks, err := c.Tasks()
			if err != nil {
				return err
			}
			printTasks(tasks, showDone)
			return nil
		},
	}
	cmd.Flags().BoolVarP(&showDone, "done", "d", false, "also show tasks finished today")

	add := &cobra.Command{
		Use:     "add <text>",
		Aliases: []string{"a", "new"},
		Short:   "Add a task: dates, times, #project and !high are read from the text",
		Example: "  i tasks add pay rent friday 9:00 #home !high\n  i tasks add water plants every monday",
		Args:    cobra.MinimumNArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := newClient()
			if err != nil {
				return err
			}
			t, err := c.AddTask(strings.Join(args, " "))
			if err != nil {
				return err
			}
			if jsonOutput {
				return printJSON(t)
			}
			say(okStyle.Render("✓ ") + "Added" + strings.TrimPrefix(taskLine(t, 0), "    ○"))
			return nil
		},
	}

	toggle := func(use, short, title string, done bool, aliases ...string) *cobra.Command {
		return &cobra.Command{
			Use:     use + " [search]",
			Aliases: aliases,
			Short:   short,
			RunE: func(cmd *cobra.Command, args []string) error {
				c, err := newClient()
				if err != nil {
					return err
				}
				tasks, err := c.Tasks()
				if err != nil {
					return err
				}
				picked, err := choose(tasks, strings.Join(args, " "), title, !done)
				if err != nil {
					return err
				}
				for _, t := range picked {
					if _, err := c.SetDone(t.ID, done); err != nil {
						return err
					}
					if done {
						success("Done  %s", doneStyle.Render(t.Text))
					} else {
						success("Reopened  %s", t.Text)
					}
				}
				return nil
			},
		}
	}

	remove := &cobra.Command{
		Use:     "rm [search]",
		Aliases: []string{"delete", "remove"},
		Short:   "Delete tasks for good",
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := newClient()
			if err != nil {
				return err
			}
			tasks, err := c.Tasks()
			if err != nil {
				return err
			}
			picked, err := choose(tasks, strings.Join(args, " "), "Delete which tasks?", false)
			if err != nil {
				return err
			}
			if len(picked) == 0 {
				return nil
			}
			if interactive && !yes {
				confirmed := false
				label := fmt.Sprintf("Delete %d tasks?", len(picked))
				if len(picked) == 1 {
					label = fmt.Sprintf("Delete %q?", picked[0].Text)
				}
				if err := huh.NewForm(huh.NewGroup(huh.NewConfirm().Title(label).Affirmative("Delete").Negative("Keep").Value(&confirmed))).WithTheme(formTheme()).Run(); err != nil || !confirmed {
					return err
				}
			}
			for _, t := range picked {
				if err := c.DeleteTask(t.ID); err != nil {
					return err
				}
				success("Deleted  %s", faintStyle.Render(t.Text))
			}
			return nil
		},
	}
	remove.Flags().BoolVarP(&yes, "yes", "y", false, "don't ask before deleting")

	cmd.AddCommand(add, toggle("done", "Tick tasks off", "Which tasks are done?", true, "x", "check"), toggle("undo", "Reopen tasks finished today", "Reopen which tasks?", false, "reopen"), remove)
	return cmd
}

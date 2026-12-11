package main

import (
	"errors"
	"fmt"
	"io"
	"os"
	"strings"

	"charm.land/huh/v2"
	"charm.land/lipgloss/v2"
	"github.com/spf13/cobra"
)

func findNote(notes []Note, query, title string) (Note, error) {
	q := strings.ToLower(strings.TrimSpace(query))
	var found []Note
	for _, n := range notes {
		if q == "" || strings.HasPrefix(n.ID, q) || strings.Contains(strings.ToLower(n.Body), q) {
			found = append(found, n)
		}
	}
	if len(found) == 0 {
		return Note{}, fmt.Errorf("no note matches %q", query)
	}
	if len(found) == 1 && q != "" {
		return found[0], nil
	}
	if !interactive {
		return Note{}, fmt.Errorf("%d notes match %q; be more specific", len(found), query)
	}
	options := make([]huh.Option[string], 0, len(found))
	for _, n := range found {
		options = append(options, huh.NewOption(truncate(n.Title, 60)+"  "+faintStyle.Render(ago(n.UpdatedAt)), n.ID))
	}
	var id string
	if err := huh.NewForm(huh.NewGroup(
		huh.NewSelect[string]().Title(title).Options(options...).Value(&id).Height(min(len(options)+2, 14)),
	)).WithTheme(formTheme()).Run(); err != nil {
		return Note{}, err
	}
	for _, n := range found {
		if n.ID == id {
			return n, nil
		}
	}
	return Note{}, errors.New("no note chosen")
}

func preview(body string) string {
	lines := strings.Split(strings.TrimSpace(body), "\n")
	for _, line := range lines[1:] {
		if line = strings.TrimSpace(line); line != "" {
			return line
		}
	}
	return ""
}

func notesCmd() *cobra.Command {
	cmd := &cobra.Command{
		Use:     "notes",
		Aliases: []string{"note", "n"},
		Short:   "List your notes",
		Args:    cobra.NoArgs,
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := newClient()
			if err != nil {
				return err
			}
			if jsonOutput {
				return printRaw(c, "/notes")
			}
			notes, err := c.Notes()
			if err != nil {
				return err
			}
			if len(notes) == 0 {
				say(faintStyle.Render("No notes yet. Add one with `i notes add …`"))
				return nil
			}
			say()
			for _, n := range notes {
				line := "  " + textStyle.Bold(true).Render(truncate(n.Title, 50)) + "  " + faintStyle.Render(ago(n.UpdatedAt))
				say(line)
				if p := preview(n.Body); p != "" {
					say("  " + faintStyle.Render(truncate(p, 70)))
				}
				say()
			}
			return nil
		},
	}

	show := &cobra.Command{
		Use:     "show [search]",
		Aliases: []string{"cat", "open"},
		Short:   "Print a whole note",
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := newClient()
			if err != nil {
				return err
			}
			notes, err := c.Notes()
			if err != nil {
				return err
			}
			n, err := findNote(notes, strings.Join(args, " "), "Which note?")
			if err != nil {
				return err
			}
			if jsonOutput {
				return printJSON(n)
			}
			lines := strings.SplitN(strings.TrimSpace(n.Body), "\n", 2)
			say()
			say(lipgloss.NewStyle().PaddingLeft(2).Render(titleStyle.Render(lines[0]) + "  " + faintStyle.Render(ago(n.UpdatedAt))))
			if len(lines) > 1 {
				say()
				say(lipgloss.NewStyle().PaddingLeft(2).Width(80).Foreground(ink).Render(strings.TrimSpace(lines[1])))
			}
			say()
			return nil
		},
	}

	add := &cobra.Command{
		Use:     "add [text]",
		Aliases: []string{"a", "new"},
		Short:   "Add a note: from the arguments, from stdin, or in an editor",
		Example: "  i notes add \"Groceries\\nmilk, eggs\"\n  pbpaste | i notes add\n  i notes add",
		RunE: func(cmd *cobra.Command, args []string) error {
			text := strings.ReplaceAll(strings.Join(args, " "), `\n`, "\n")
			if text == "" && !interactive {
				data, err := io.ReadAll(os.Stdin)
				if err != nil {
					return err
				}
				text = string(data)
			}
			if text == "" && interactive {
				if err := huh.NewForm(huh.NewGroup(
					huh.NewText().Title("New note").Description("the first line is the title · ctrl+j for a new line, enter to save").Value(&text).Lines(8),
				)).WithTheme(formTheme()).Run(); err != nil {
					return err
				}
			}
			if strings.TrimSpace(text) == "" {
				return errors.New("the note is empty")
			}
			c, err := newClient()
			if err != nil {
				return err
			}
			n, err := c.AddNote(text)
			if err != nil {
				return err
			}
			if jsonOutput {
				return printJSON(n)
			}
			success("Added note  %s", titleStyle.Render(n.Title))
			return nil
		},
	}

	remove := &cobra.Command{
		Use:     "rm [search]",
		Aliases: []string{"delete", "remove"},
		Short:   "Delete a note",
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := newClient()
			if err != nil {
				return err
			}
			notes, err := c.Notes()
			if err != nil {
				return err
			}
			n, err := findNote(notes, strings.Join(args, " "), "Delete which note?")
			if err != nil {
				return err
			}
			if interactive && !yes {
				confirmed := false
				if err := huh.NewForm(huh.NewGroup(huh.NewConfirm().Title(fmt.Sprintf("Delete %q?", n.Title)).Affirmative("Delete").Negative("Keep").Value(&confirmed))).WithTheme(formTheme()).Run(); err != nil || !confirmed {
					return err
				}
			}
			if err := c.DeleteNote(n.ID); err != nil {
				return err
			}
			success("Deleted note  %s", faintStyle.Render(n.Title))
			return nil
		},
	}
	remove.Flags().BoolVarP(&yes, "yes", "y", false, "don't ask before deleting")

	cmd.AddCommand(show, add, remove)
	return cmd
}

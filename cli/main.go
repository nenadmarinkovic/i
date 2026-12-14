package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"os"
	"strings"

	"charm.land/huh/v2"
	"github.com/spf13/cobra"
)

var (
	jsonOutput bool
	yes        bool
)

func printJSON(v any) error {
	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", "  ")
	return enc.Encode(v)
}

func printRaw(c *Client, path string) error {
	raw, err := c.Raw(path)
	if err != nil {
		return err
	}
	var out bytes.Buffer
	if err := json.Indent(&out, raw, "", "  "); err != nil {
		return err
	}
	out.WriteByte('\n')
	_, err = out.WriteTo(os.Stdout)
	return err
}

func loginCmd() *cobra.Command {
	return &cobra.Command{
		Use:   "login",
		Short: "Save the server address and CLI token",
		Args:  cobra.NoArgs,
		RunE: func(cmd *cobra.Command, args []string) error {
			if !interactive {
				return errors.New("run `i login` in a terminal, or set I_URL and I_TOKEN")
			}
			cfg := Config{URL: defaultURL}
			if path, err := configPath(); err == nil {
				if data, err := os.ReadFile(path); err == nil {
					_ = json.Unmarshal(data, &cfg)
				}
			}
			token := ""
			err := huh.NewForm(huh.NewGroup(
				huh.NewInput().Title("Server").Value(&cfg.URL).Validate(func(s string) error {
					u, err := url.Parse(strings.TrimSpace(s))
					if err != nil || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") {
						return errors.New("enter a full address like https://i.example.com")
					}
					return nil
				}),
				huh.NewInput().Title("Token").Description("CLI_TOKEN from the server's environment").EchoMode(huh.EchoModePassword).Value(&token).Validate(func(s string) error {
					if strings.TrimSpace(s) == "" && cfg.Token == "" {
						return errors.New("the token is required")
					}
					return nil
				}),
			)).WithTheme(formTheme()).Run()
			if err != nil {
				return err
			}
			cfg.URL = strings.TrimRight(strings.TrimSpace(cfg.URL), "/")
			if t := strings.TrimSpace(token); t != "" {
				cfg.Token = t
			}
			c := &Client{cfg: cfg, http: httpClient()}
			if _, err := c.Focus(); err != nil {
				return fmt.Errorf("couldn't sign in: %w", err)
			}
			path, err := saveConfig(cfg)
			if err != nil {
				return err
			}
			success("Signed in to %s", cfg.URL)
			say("  " + faintStyle.Render("saved to "+path))
			return nil
		},
	}
}

func alias(use, short string, commands ...*cobra.Command) *cobra.Command {
	cmd := &cobra.Command{Use: use, Short: short}
	cmd.AddCommand(commands...)
	return cmd
}

func root() *cobra.Command {
	cmd := &cobra.Command{
		Use:   "i",
		Short: "Your dashboard in the terminal: run plain `i` for the full-screen app",
		Args:  cobra.NoArgs,
		RunE: func(cmd *cobra.Command, args []string) error {
			if interactive && !jsonOutput {
				return runApp(pToday)
			}
			return runToday(cmd, args)
		},
		SilenceUsage:  true,
		SilenceErrors: true,
	}
	cmd.PersistentFlags().BoolVar(&jsonOutput, "json", false, "print raw JSON")
	cmd.AddCommand(todayCmd(), tasksCmd(), notesCmd(), focusCmd(), loginCmd())
	cmd.AddCommand(
		sectionCmd("bookmarks", "Your bookmarks", pBookmarks, "/bookmarks"),
		sectionCmd("mail", "Your inbox", pMail, "/mail"),
		sectionCmd("sites", "Sites deployed with Dokploy", pSites, "/sites"),
		sectionCmd("server", "Server health, backups and Docker", pServer, "/server"),
		sectionCmd("usage", "API spend, hosting costs and credits", pUsage, "/usage"),
	)

	cmd.AddCommand(alias("get", "Same as the plain commands: i get tasks, i get notes, i get focus", todayCmd(), tasksCmd(), notesCmd(), focusCmd()))
	setFocus := focusCmd()
	setFocus.Args = cobra.ExactArgs(1)
	cmd.AddCommand(alias("set", "Change things: i set focus 25", setFocus))
	return cmd
}

func sectionCmd(use, short string, start int, path string) *cobra.Command {
	return &cobra.Command{
		Use:   use,
		Short: short + " (opens the app there; --json prints the data)",
		Args:  cobra.NoArgs,
		RunE: func(cmd *cobra.Command, args []string) error {
			if jsonOutput || !interactive {
				c, err := newClient()
				if err != nil {
					return err
				}
				return printRaw(c, path)
			}
			return runApp(start)
		},
	}
}

func main() {
	if err := root().Execute(); err != nil {
		if errors.Is(err, huh.ErrUserAborted) {
			os.Exit(130)
		}
		failure(err)
		os.Exit(1)
	}
}

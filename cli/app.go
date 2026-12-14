package main

import (
	"fmt"
	"net/http"
	"os/exec"
	"runtime"
	"strings"
	"time"

	"charm.land/bubbles/v2/textinput"
	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
)

type hint struct{ key, label string }

type page interface {
	name() string
	load(c *Client) tea.Cmd
	loaded(v any, err error)
	key(a *app, k string) (tea.Cmd, bool)
	view(a *app, width, height int) string
	hints() []hint
	badge() (string, lipgloss.Style)
	every() time.Duration
}

type state struct {
	loading bool
	err     error
	at      time.Time
}

func (s *state) start() bool {
	if s.loading {
		return false
	}
	s.loading = true
	return true
}

func (s *state) done(err error) {
	s.loading = false
	s.err = err
	if err == nil {
		s.at = time.Now()
	}
}

func (s state) ready() bool { return !s.at.IsZero() }

type loadedMsg struct {
	page int
	v    any
	err  error
}

type doneMsg struct {
	page    int
	text    string
	err     error
	refresh []int
}

type clockMsg time.Time

type prompt struct {
	label  string
	submit func(a *app, value string) tea.Cmd
	live   func(a *app, value string)
}

type app struct {
	c       *Client
	pages   []page
	active  int
	width   int
	height  int
	input   textinput.Model
	asking  *prompt
	confirm string
	note    string
	noteErr bool
	noteAt  time.Time
	help    bool
	now     time.Time
}

const (
	pToday = iota
	pFocus
	pTasks
	pNotes
	pLinks
	pMail
	pSites
	pServer
	pUsage
)

func newApp(c *Client, start int) *app {
	in := textinput.New()
	in.Prompt = ""
	in.CharLimit = 300
	styles := in.Styles()
	styles.Focused.Text = textStyle
	styles.Cursor.Color = signal
	in.SetStyles(styles)
	return &app{
		c:      c,
		active: start,
		input:  in,
		now:    time.Now(),
		pages: []page{
			&todayPage{}, &focusPage{}, &tasksPage{}, &notesPage{}, &linksPage{},
			&mailPage{folder: "INBOX"}, &sitesPage{}, &serverPage{}, &usagePage{},
		},
	}
}

func (a *app) loadPage(i int) tea.Cmd {
	cmd := a.pages[i].load(a.c)
	if cmd == nil {
		return nil
	}
	return func() tea.Msg {
		msg := cmd()
		if m, ok := msg.(loadedMsg); ok {
			m.page = i
			return m
		}
		return msg
	}
}

func (a *app) loadAll(pages ...int) tea.Cmd {
	cmds := []tea.Cmd{}
	for _, i := range pages {
		cmds = append(cmds, a.loadPage(i))
	}
	return tea.Batch(cmds...)
}

func fetch[T any](get func() (T, error)) tea.Cmd {
	return func() tea.Msg {
		v, err := get()
		return loadedMsg{v: v, err: err}
	}
}

func (a *app) act(text string, refresh []int, run func() error) tea.Cmd {
	page := a.active
	return func() tea.Msg {
		return doneMsg{page: page, text: text, err: run(), refresh: refresh}
	}
}

func (a *app) armed(k, id, what string) bool {
	if a.confirm == k+":"+id {
		a.confirm = ""
		return true
	}
	a.confirm = k + ":" + id
	a.flash("Press "+k+" again to "+what, false)
	return false
}

func (a *app) flash(text string, isErr bool) {
	a.note, a.noteErr, a.noteAt = text, isErr, time.Now()
}

func (a *app) ask(label, value string, p prompt) tea.Cmd {
	p.label = label
	a.asking = &p
	a.input.SetValue(value)
	a.input.CursorEnd()
	return a.input.Focus()
}

func (a *app) Init() tea.Cmd {
	return tea.Batch(
		a.loadAll(pToday, pFocus, pTasks, pNotes, pLinks, pMail, pSites, pServer, pUsage),
		tea.Tick(time.Second, func(t time.Time) tea.Msg { return clockMsg(t) }),
	)
}

func (a *app) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		a.width, a.height = msg.Width, msg.Height
	case clockMsg:
		a.now = time.Time(msg)
		next := tea.Tick(time.Second, func(t time.Time) tea.Msg { return clockMsg(t) })
		cmds := []tea.Cmd{next}
		for i, p := range a.pages {
			if every := p.every(); every > 0 && (i == a.active || i == pFocus) {
				if s := pageState(p); s != nil && !s.loading && a.now.Sub(s.at) >= every {
					cmds = append(cmds, a.loadPage(i))
				}
			}
		}
		if a.note != "" && a.now.Sub(a.noteAt) > 4*time.Second {
			a.note = ""
		}
		return a, tea.Batch(cmds...)
	case loadedMsg:
		a.pages[msg.page].loaded(msg.v, msg.err)
	case doneMsg:
		if msg.err != nil {
			a.flash(msg.err.Error(), true)
		} else if msg.text != "" {
			a.flash(msg.text, false)
		}
		return a, a.loadAll(msg.refresh...)
	case editedMsg:
		return a, a.pages[pNotes].(*notesPage).edited(a, msg)
	case openedMsg:
		a.pages[pMail].(*mailPage).opened(a, msg)
	case tea.PasteMsg:
		if a.asking != nil {
			var cmd tea.Cmd
			a.input, cmd = a.input.Update(msg)
			return a, cmd
		}
	case tea.KeyPressMsg:
		return a, a.keypress(msg)
	}
	return a, nil
}

func pageState(p page) *state {
	if s, ok := p.(interface{ st() *state }); ok {
		return s.st()
	}
	return nil
}

func (s *state) st() *state { return s }

func (a *app) keypress(msg tea.KeyPressMsg) tea.Cmd {
	k := msg.String()
	if k == "ctrl+c" {
		return tea.Quit
	}
	if a.asking != nil {
		switch k {
		case "esc":
			p := a.asking
			a.asking = nil
			a.input.Blur()
			if p.live != nil {
				p.live(a, "")
			}
			return nil
		case "enter":
			p := a.asking
			value := strings.TrimSpace(a.input.Value())
			a.asking = nil
			a.input.Blur()
			if p.live != nil {
				p.live(a, value)
				return nil
			}
			if value == "" {
				return nil
			}
			return p.submit(a, value)
		}
		var cmd tea.Cmd
		a.input, cmd = a.input.Update(msg)
		if a.asking.live != nil {
			a.asking.live(a, a.input.Value())
		}
		return cmd
	}
	if a.help {
		a.help = false
		return nil
	}
	if a.confirm != "" && strings.SplitN(a.confirm, ":", 2)[0] != k {
		a.confirm = ""
	}
	if cmd, ok := a.pages[a.active].key(a, k); ok {
		return cmd
	}
	switch k {
	case "q":
		return tea.Quit
	case "?":
		a.help = true
	case "tab", "]":
		return a.goTo((a.active + 1) % len(a.pages))
	case "shift+tab", "[":
		return a.goTo((a.active + len(a.pages) - 1) % len(a.pages))
	case "r":
		a.flash("Refreshing "+a.pages[a.active].name(), false)
		return a.loadPage(a.active)
	case "1", "2", "3", "4", "5", "6", "7", "8", "9":
		return a.goTo(int(k[0] - '1'))
	}
	return nil
}

func (a *app) goTo(i int) tea.Cmd {
	a.active = i
	a.confirm = ""
	if s := pageState(a.pages[i]); s != nil && !s.loading && (s.err != nil || time.Since(s.at) > time.Minute) {
		return a.loadPage(i)
	}
	return nil
}

func (a *app) View() tea.View {
	v := tea.NewView(a.render())
	v.AltScreen = true
	v.WindowTitle = "i · " + a.pages[a.active].name()
	return v
}

const sideWidth = 18

func (a *app) render() string {
	if a.width == 0 {
		return ""
	}
	header := a.header()
	footer := a.footer()
	bodyHeight := max(1, a.height-lipgloss.Height(header)-lipgloss.Height(footer))
	var body string
	if a.help {
		body = a.helpView(a.width)
	} else if a.width >= 72 {
		side := a.sidebar(bodyHeight)
		width := a.width - sideWidth - 2
		content := a.content(width, bodyHeight)
		body = lipgloss.JoinHorizontal(lipgloss.Top, side, "  ", content)
	} else {
		body = a.content(a.width-2, bodyHeight)
	}
	body = lipgloss.NewStyle().Height(bodyHeight).MaxHeight(bodyHeight).Render(body)
	return lipgloss.JoinVertical(lipgloss.Left, header, body, footer)
}

func (a *app) content(width, height int) string {
	p := a.pages[a.active]
	s := pageState(p)
	if s != nil && !s.ready() {
		msg := faintStyle.Render("Loading " + strings.ToLower(p.name()) + "…")
		if s.err != nil {
			msg = errorStyle.Render("✗ ") + textStyle.Render(s.err.Error()) + faintStyle.Render("  · r to try again")
		}
		return lipgloss.NewStyle().Width(width).Padding(1, 0).Render(msg)
	}
	return lipgloss.NewStyle().MaxWidth(width).Render(p.view(a, width, height))
}

func (a *app) header() string {
	left := " " + signalStyle.Bold(true).Render("i") + faintStyle.Render("  "+a.c.cfg.URL[strings.Index(a.c.cfg.URL, "//")+2:])
	right := faintStyle.Render(a.now.Format("Monday, 2 January")) + "  " + titleStyle.Render(a.now.Format("15:04")) + " "
	gap := max(1, a.width-lipgloss.Width(left)-lipgloss.Width(right))
	return "\n" + left + strings.Repeat(" ", gap) + right + "\n"
}

func (a *app) sidebar(height int) string {
	rows := []string{}
	for i, p := range a.pages {
		name := p.name()
		badge, style := p.badge()
		label := fmt.Sprintf("%d  %s", i+1, name)
		var line string
		if i == a.active {
			line = signalStyle.Render("▍") + titleStyle.Render(label)
		} else {
			line = " " + faintStyle.Render(fmt.Sprintf("%d  ", i+1)) + textStyle.Render(name)
		}
		if badge != "" {
			gap := max(1, sideWidth-1-lipgloss.Width(line)-lipgloss.Width(badge))
			line += strings.Repeat(" ", gap) + style.Render(badge)
		}
		rows = append(rows, line)
	}
	return lipgloss.NewStyle().Width(sideWidth).Height(height).PaddingTop(1).Render(strings.Join(rows, "\n"))
}

func (a *app) footer() string {
	if a.asking != nil {
		a.input.SetWidth(max(10, a.width-lipgloss.Width(a.asking.label)-6))
		return "\n " + signalStyle.Bold(true).Render(a.asking.label) + " " + a.input.View() + "\n" + faintStyle.Render(" enter to confirm · esc to cancel")
	}
	parts := []string{}
	for _, h := range a.pages[a.active].hints() {
		parts = append(parts, textStyle.Render(h.key)+" "+faintStyle.Render(h.label))
	}
	sep := faintStyle.Render("  ·  ")
	for _, extra := range [][2]string{{"r", "refresh"}, {"q", "quit"}, {"?", "help"}} {
		item := textStyle.Render(extra[0]) + " " + faintStyle.Render(extra[1])
		if lipgloss.Width(" "+strings.Join(append(parts, item), sep)) <= a.width || extra[0] == "?" {
			parts = append(parts, item)
		}
	}
	for len(parts) > 1 && lipgloss.Width(" "+strings.Join(parts, sep)) > a.width {
		parts = append(parts[:len(parts)-2], parts[len(parts)-1])
	}
	keys := " " + strings.Join(parts, sep)
	status := ""
	if a.note != "" {
		if a.noteErr {
			status = " " + errorStyle.Render("✗ ") + textStyle.Render(a.note)
		} else {
			status = " " + okStyle.Render("✓ ") + textStyle.Render(a.note)
		}
	} else if s := pageState(a.pages[a.active]); s != nil && s.ready() {
		line := "updated " + sinceShort(s.at, a.now)
		if s.loading {
			line = "refreshing…"
		}
		if s.err != nil {
			status = " " + errorStyle.Render("✗ ") + faintStyle.Render(s.err.Error())
		} else {
			status = " " + faintStyle.Render(line)
		}
	}
	return "\n" + truncateStyled(status, a.width) + "\n" + truncateStyled(keys, a.width)
}

func (a *app) helpView(width int) string {
	rows := [][2]string{
		{"1 – 9", "jump to a section"},
		{"tab  shift+tab", "next or previous section"},
		{"j k  ↑ ↓", "move, or scroll"},
		{"g G", "top or bottom"},
		{"enter", "open"},
		{"/", "filter or search"},
		{"r", "refresh this section"},
		{"q", "quit"},
		{"", ""},
		{"Tasks", "a add · x done · e rename · d delete · D show done"},
		{"Notes", "a new · e edit in $EDITOR · d delete"},
		{"Focus", "← → pick a length · enter start · x stop"},
		{"Links", "enter open in browser"},
		{"Mail", "← → folder · enter read · / search"},
		{"Sites", "enter open site · o open in Dokploy"},
	}
	out := []string{"", "  " + titleStyle.Render("Keys"), ""}
	for _, r := range rows {
		out = append(out, "  "+lipgloss.NewStyle().Width(18).Render(textStyle.Render(r[0]))+faintStyle.Render(r[1]))
	}
	out = append(out, "", "  "+faintStyle.Render("any key to close"))
	return lipgloss.NewStyle().Width(width).Render(strings.Join(out, "\n"))
}

func truncateStyled(s string, width int) string {
	return lipgloss.NewStyle().MaxWidth(width).Render(s)
}

func sinceShort(t, now time.Time) string {
	d := now.Sub(t)
	switch {
	case d < 10*time.Second:
		return "just now"
	case d < time.Minute:
		return fmt.Sprintf("%ds ago", int(d.Seconds()))
	case d < time.Hour:
		return fmt.Sprintf("%dm ago", int(d.Minutes()))
	case d < 24*time.Hour:
		return fmt.Sprintf("%dh ago", int(d.Hours()))
	}
	return fmt.Sprintf("%dd ago", int(d.Hours()/24))
}

func openURL(target string) tea.Cmd {
	return func() tea.Msg {
		name := "xdg-open"
		if runtime.GOOS == "darwin" {
			name = "open"
		}
		if err := exec.Command(name, target).Start(); err != nil {
			return doneMsg{page: -1, err: err}
		}
		return doneMsg{page: -1, text: "Opened " + truncate(target, 60)}
	}
}

func runApp(start int) error {
	cfg, err := loadConfig()
	if err != nil {
		return err
	}
	c := &Client{cfg: cfg, http: &http.Client{Timeout: 60 * time.Second}}
	_, err = tea.NewProgram(newApp(c, start)).Run()
	return err
}

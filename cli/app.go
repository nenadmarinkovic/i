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
	c          *Client
	pages      []page
	active     int
	width      int
	height     int
	input      textinput.Model
	asking     *prompt
	confirm    string
	note       string
	noteErr    bool
	noteAt     time.Time
	help       bool
	now        time.Time
	split      bool
	splitPct   int
	previewing bool
}

const (
	pToday = iota
	pFocus
	pTasks
	pNotes
	pBookmarks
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
	styles.Cursor.Color = liveBar
	in.SetStyles(styles)
	return &app{
		c:        c,
		active:   start,
		input:    in,
		now:      time.Now(),
		split:    true,
		splitPct: 45,
		pages: []page{
			&todayPage{}, &focusPage{}, &tasksPage{}, &notesPage{}, &bookmarksPage{},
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
		a.loadAll(pToday, pFocus, pTasks, pNotes, pBookmarks, pMail, pSites, pServer, pUsage),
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
	if _, ok := a.pages[a.active].(previewer); ok {
		switch k {
		case "p":
			a.split = !a.split
			return nil
		case "<", ",":
			a.splitPct = max(25, a.splitPct-5)
			return nil
		case ">", ".":
			a.splitPct = min(70, a.splitPct+5)
			return nil
		}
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

const sideWidth = 22

type previewer interface {
	preview(a *app, width, height int) (title, body string, ok bool)
}

func (a *app) render() string {
	if a.width == 0 {
		return ""
	}
	header := a.header()
	footer := a.footer()
	height := max(3, a.height-lipgloss.Height(header)-lipgloss.Height(footer))
	var body string
	switch {
	case a.help:
		body = lipgloss.Place(a.width, height, lipgloss.Center, lipgloss.Center, a.helpView(min(a.width, 72), min(height, 22)))
	case a.width >= 100:
		body = lipgloss.JoinHorizontal(lipgloss.Top, a.sidebar(height), a.content(a.width-sideWidth, height))
	default:
		tabs := a.tabs()
		body = tabs + "\n" + a.content(a.width, height-lipgloss.Height(tabs))
	}
	return lipgloss.JoinVertical(lipgloss.Left, header, body, footer)
}

func (a *app) status() []string {
	if a.note != "" {
		if a.noteErr {
			return []string{errorStyle.Render("✗ ") + textStyle.Render(a.note)}
		}
		return []string{okStyle.Render("✓ ") + textStyle.Render(a.note)}
	}
	s := pageState(a.pages[a.active])
	switch {
	case s == nil || !s.ready():
		return nil
	case s.loading:
		return []string{liveStyle.Render("refreshing…")}
	case s.err != nil:
		return []string{errorStyle.Render("✗ ") + faintStyle.Render(s.err.Error())}
	}
	return []string{faintStyle.Render("updated " + sinceShort(s.at, a.now))}
}

func (a *app) content(width, height int) string {
	p := a.pages[a.active]
	tags := []string{}
	if badge, style := p.badge(); badge != "" {
		tags = append(tags, style.Render(badge))
	}
	main := box{title: p.name(), tags: tags, foot: a.status(), width: width, height: height, active: true}
	s := pageState(p)
	if s != nil && !s.ready() {
		msg := liveStyle.Render("Loading " + strings.ToLower(p.name()) + "…")
		if s.err != nil {
			msg = errorStyle.Render("✗ ") + textStyle.Render(s.err.Error()) + faintStyle.Render("  · r to try again")
		}
		main.body = "\n" + msg
		return main.render()
	}
	if pv, ok := p.(previewer); ok && a.split && width >= 90 {
		listWidth := width * a.splitPct / 100
		title, preview, show := pv.preview(a, width-listWidth-4, height-2)
		if show {
			a.previewing = true
			main.width = listWidth
			main.body = p.view(a, listWidth-4, height-2)
			side := box{title: title, body: preview, width: width - listWidth, height: height}
			return lipgloss.JoinHorizontal(lipgloss.Top, main.render(), side.render())
		}
	}
	a.previewing = false
	main.body = p.view(a, width-4, height-2)
	return main.render()
}

func (a *app) header() string {
	host := a.c.cfg.URL[strings.Index(a.c.cfg.URL, "//")+2:]
	left := " " + lipgloss.NewStyle().Foreground(lipgloss.Color("#ffffff")).Background(liveBar).Bold(true).Render(" i ") + "  " + mutedStyle.Render(host)
	right := ""
	if f := a.pages[pFocus].(*focusPage); f.running(a.now) {
		right = pill("● focus "+clock(f.f.Running.End.Sub(a.now).Round(time.Second)), "live") + "   "
	}
	right += faintStyle.Render(a.now.Format("Monday, 2 January")) + "  " + titleStyle.Render(a.now.Format("15:04")) + " "
	gap := max(1, a.width-lipgloss.Width(left)-lipgloss.Width(right))
	return "\n" + left + strings.Repeat(" ", gap) + right
}

func (a *app) sidebar(height int) string {
	rows := []string{""}
	inner := sideWidth - 4
	for i, p := range a.pages {
		badge, style := p.badge()
		num := faintStyle.Render(fmt.Sprintf("%d ", i+1))
		name := textStyle.Render(p.name())
		if i == a.active {
			num = liveStyle.Render(fmt.Sprintf("%d ", i+1))
			name = lipgloss.NewStyle().Foreground(ink).Bold(true).Render(p.name())
		}
		line := num + name
		if badge != "" {
			b := style.Render(badge)
			line += strings.Repeat(" ", max(1, inner-1-lipgloss.Width(line)-lipgloss.Width(b))) + b
		}
		rows = append(rows, selRow(i == a.active, line, inner))
	}
	return box{title: "i", body: strings.Join(rows, "\n"), width: sideWidth, height: height}.render()
}

func (a *app) tabs() string {
	parts := []string{}
	for i, p := range a.pages {
		label := p.name()
		if badge, style := p.badge(); badge != "" {
			label += " " + style.Render(badge)
		}
		if i == a.active {
			parts = append(parts, lipgloss.NewStyle().Foreground(live).Background(liveBg).Bold(true).Padding(0, 1).Render(p.name()))
		} else {
			parts = append(parts, " "+mutedStyle.Render(label)+" ")
		}
	}
	line := " " + strings.Join(parts, "")
	if lipgloss.Width(line) > a.width {
		parts = parts[:0]
		for i, p := range a.pages {
			if i == a.active {
				parts = append(parts, lipgloss.NewStyle().Foreground(live).Background(liveBg).Bold(true).Padding(0, 1).Render(fmt.Sprintf("%d %s", i+1, p.name())))
			} else {
				parts = append(parts, " "+faintStyle.Render(fmt.Sprint(i+1))+" ")
			}
		}
		line = " " + strings.Join(parts, "")
	}
	return truncateStyled(line, a.width)
}

func (a *app) footer() string {
	if a.asking != nil {
		a.input.SetWidth(max(10, a.width-lipgloss.Width(a.asking.label)-30))
		return " " + pill(a.asking.label, "live") + " " + a.input.View() + "  " + faintStyle.Render("enter confirm · esc cancel")
	}
	hints := a.pages[a.active].hints()
	if _, ok := a.pages[a.active].(previewer); ok && a.width-sideWidth >= 90 {
		hints = append(hints, hint{"p", "preview"}, hint{"< >", "resize"})
	}
	parts := []string{}
	for _, h := range hints {
		parts = append(parts, lipgloss.NewStyle().Foreground(ink).Bold(true).Render(h.key)+" "+faintStyle.Render(h.label))
	}
	sep := "   "
	for _, extra := range []hint{{"tab", "section"}, {"r", "refresh"}, {"q", "quit"}, {"?", "help"}} {
		item := lipgloss.NewStyle().Foreground(ink).Bold(true).Render(extra.key) + " " + faintStyle.Render(extra.label)
		if lipgloss.Width(" "+strings.Join(append(parts, item), sep)) <= a.width || extra.key == "?" {
			parts = append(parts, item)
		}
	}
	for len(parts) > 1 && lipgloss.Width(" "+strings.Join(parts, sep)) > a.width {
		parts = append(parts[:len(parts)-2], parts[len(parts)-1])
	}
	return truncateStyled(" "+strings.Join(parts, sep), a.width)
}

func (a *app) helpView(width, height int) string {
	rows := [][2]string{
		{"1 – 9", "jump to a section"},
		{"tab  shift+tab", "next or previous section"},
		{"j k  ↑ ↓", "move, or scroll"},
		{"g G", "top or bottom"},
		{"enter", "open"},
		{"/", "filter or search"},
		{"p  < >", "show preview, resize it"},
		{"r", "refresh this section"},
		{"q", "quit"},
		{"", ""},
		{"Tasks", "a add · x done · e rename · d delete · D show done"},
		{"Notes", "a new · e edit in $EDITOR · d delete"},
		{"Focus", "← → pick a length · enter start · x stop"},
		{"Bookmarks", "enter open in browser"},
		{"Mail", "← → folder · enter read · / search"},
		{"Sites", "enter open site · o open in Dokploy"},
	}
	out := []string{""}
	for _, r := range rows {
		out = append(out, lipgloss.NewStyle().Width(18).Render(lipgloss.NewStyle().Foreground(ink).Bold(true).Render(r[0]))+faintStyle.Render(r[1]))
	}
	return box{title: "Keys", body: strings.Join(out, "\n"), foot: []string{faintStyle.Render("any key to close")}, width: width, height: min(height, len(out)+3), active: true}.render()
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

package main

import (
	"fmt"
	"image/color"
	"math"
	"slices"
	"strings"
	"time"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
)

var (
	warn      = pick(lipgloss.Color("#995600"), lipgloss.Color("#f5c66d"))
	warnBar   = pick(lipgloss.Color("#f8ac3d"), lipgloss.Color("#f3b94c"))
	warnBg    = pick(lipgloss.Color("#f0e7da"), lipgloss.Color("#342b1c"))
	warnStyle = lipgloss.NewStyle().Foreground(warn)
	pickStyle = lipgloss.NewStyle().Foreground(ink).Bold(true)
	plain     = lipgloss.NewStyle()
)

func toneStyle(tone string) lipgloss.Style {
	switch tone {
	case "bad", "alert", "error", "failed":
		return signalStyle
	case "warn", "caution":
		return warnStyle
	case "busy", "running", "deploying":
		return skyStyle
	}
	return okStyle
}

func toneColor(fraction, warnAt, badAt float64) color.Color {
	switch {
	case fraction >= badAt:
		return alertBar
	case fraction >= warnAt:
		return warnBar
	}
	return muted
}

func fbar(fraction float64, width int, fill color.Color) string {
	fraction = math.Max(0, math.Min(1, fraction))
	filled := int(math.Round(fraction * float64(width)))
	return lipgloss.NewStyle().Foreground(fill).Render(strings.Repeat("━", filled)) +
		lipgloss.NewStyle().Foreground(rule).Render(strings.Repeat("━", width-filled))
}

func pct(fraction float64) string {
	return fmt.Sprintf("%d%%", int(math.Round(fraction*100)))
}

func fmtBytes(n float64) string {
	units := []string{"B", "KB", "MB", "GB", "TB"}
	i := 0
	for n >= 1024 && i < len(units)-1 {
		n /= 1024
		i++
	}
	if n >= 100 || i == 0 {
		return fmt.Sprintf("%.0f %s", n, units[i])
	}
	return fmt.Sprintf("%.1f %s", n, units[i])
}

func money(amount float64, currency string) string {
	symbol := map[string]string{"USD": "$", "EUR": "€", "GBP": "£"}[strings.ToUpper(currency)]
	if symbol == "" {
		return fmt.Sprintf("%.2f %s", amount, strings.ToUpper(currency))
	}
	if amount < 0 {
		return fmt.Sprintf("−%s%.2f", symbol, -amount)
	}
	return fmt.Sprintf("%s%.2f", symbol, amount)
}

func monies(list []Money) string {
	if len(list) == 0 {
		return money(0, "EUR")
	}
	parts := []string{}
	for _, m := range list {
		parts = append(parts, money(m.Amount, m.Currency))
	}
	return strings.Join(parts, " + ")
}

func plural(n int, word string) string {
	if n == 1 {
		return fmt.Sprintf("%d %s", n, word)
	}
	return fmt.Sprintf("%d %ss", n, word)
}

func agoAt(stamp string, now time.Time) string {
	t, err := time.Parse(time.RFC3339, stamp)
	if err != nil {
		return ""
	}
	return sinceShort(t, now)
}

func section(title string, extra ...string) string {
	return headStyle.Render(title) + faintStyle.Render(strings.Join(extra, ""))
}

func kv(label, value string, width int) string {
	return faintStyle.Render(lipgloss.NewStyle().Width(width).Render(label)) + value
}

type list struct {
	sel int
}

func (l *list) key(k string, n, page int) bool {
	switch k {
	case "j", "down", "ctrl+n":
		l.sel++
	case "k", "up", "ctrl+p":
		l.sel--
	case "g", "home":
		l.sel = 0
	case "G", "end":
		l.sel = n - 1
	case "pgdown", "ctrl+d", "space":
		l.sel += max(1, page)
	case "pgup", "ctrl+u":
		l.sel -= max(1, page)
	default:
		return false
	}
	l.clamp(n)
	return true
}

func (l *list) clamp(n int) {
	l.sel = max(0, min(l.sel, n-1))
}

func window(lines []string, focus, height int, top *int) string {
	if height <= 0 || len(lines) == 0 {
		return strings.Join(lines, "\n")
	}
	if focus < *top {
		*top = focus
	}
	if focus >= *top+height {
		*top = focus - height + 1
	}
	*top = max(0, min(*top, len(lines)-height))
	return strings.Join(lines[*top:min(len(lines), *top+height)], "\n")
}

type scroller struct {
	top    int
	height int
	total  int
}

func (s *scroller) key(k string) bool {
	switch k {
	case "j", "down":
		s.top++
	case "k", "up":
		s.top--
	case "g", "home":
		s.top = 0
	case "G", "end":
		s.top = s.total
	case "pgdown", "ctrl+d", "space":
		s.top += max(1, s.height-2)
	case "pgup", "ctrl+u":
		s.top -= max(1, s.height-2)
	default:
		return false
	}
	return true
}

func (s *scroller) view(content string, height int) string {
	lines := strings.Split(content, "\n")
	s.height, s.total = height, len(lines)
	s.top = max(0, min(s.top, len(lines)-height))
	out := lines[s.top:min(len(lines), s.top+height)]
	if s.top+height < len(lines) && len(out) > 0 {
		out[len(out)-1] = faintStyle.Render(fmt.Sprintf("  ↓ %d more", len(lines)-s.top-height+1))
	}
	return strings.Join(out, "\n")
}

func taskCols(width int) []col {
	if width < 60 {
		return flex(width-4, col{width: 12})
	}
	return flex(width-4, col{width: 18}, col{width: 4}, col{width: 14})
}

func taskHead(width int) string {
	cols := taskCols(width)
	if len(cols) == 2 {
		return "   " + thead(cols, "Task", "When")
	}
	return "   " + thead(cols, "Task", "When", "", "Project")
}

func taskRow(t Task, width int, selected bool) string {
	mark := faintStyle.Render("○")
	style := textStyle
	if t.Done {
		mark, style = lipgloss.NewStyle().Foreground(okBar).Render("●"), doneStyle
	}
	if selected {
		style = style.Bold(true)
	}
	project := ""
	if t.Project != nil {
		project = projectStyle.Render("#" + strings.ReplaceAll(*t.Project, " ", "-"))
	}
	cols := taskCols(width)
	if len(cols) == 2 {
		return selRow(selected, " "+mark+" "+cells(cols, style.Render(t.Text), whenTag(t)), width)
	}
	return selRow(selected, " "+mark+" "+cells(cols, style.Render(t.Text), whenTag(t), priorityTag(t.Priority), project), width)
}

type todayPage struct {
	state
	d  Today
	sc scroller
}

func (p *todayPage) name() string                    { return "Today" }
func (p *todayPage) every() time.Duration            { return 5 * time.Minute }
func (p *todayPage) hints() []hint                   { return []hint{{"j/k", "scroll"}} }
func (p *todayPage) badge() (string, lipgloss.Style) { return "", plain }

func (p *todayPage) load(c *Client) tea.Cmd {
	if !p.start() {
		return nil
	}
	return fetch(c.Today)
}

func (p *todayPage) loaded(v any, err error) {
	if err == nil {
		p.d = v.(Today)
	}
	p.done(err)
}

func (p *todayPage) key(a *app, k string) (tea.Cmd, bool) {
	return nil, p.sc.key(k)
}

func (p *todayPage) view(a *app, width, height int) string {
	d := p.d
	out := []string{""}
	date, _ := time.Parse("2006-01-02", d.Date)
	head := titleStyle.Render(date.Format("Monday, 2 January"))
	if w := d.Weather; w != nil {
		head += faintStyle.Render(fmt.Sprintf("   %s %d°  ↑%d° ↓%d°", w.Condition, int(math.Round(w.Temperature)), int(math.Round(w.High)), int(math.Round(w.Low))))
		if w.RainChance >= 30 {
			head += skyStyle.Render(fmt.Sprintf("  rain %d%%", int(w.RainChance)))
		}
	}
	out = append(out, head)
	if d.Summary != "" {
		out = append(out, "", lipgloss.NewStyle().Foreground(ink).Width(min(width-2, 84)).Render(d.Summary))
	}

	out = append(out, "", section("Due", fmt.Sprintf("  %d", len(d.Tasks))))
	if len(d.Tasks) == 0 {
		out = append(out, faintStyle.Render("Nothing due today."))
	}
	for _, t := range d.Tasks {
		out = append(out, taskRow(t, width, false))
	}

	f := a.pages[pFocus].(*focusPage).f
	if !a.pages[pFocus].(*focusPage).ready() {
		f = d.Focus
	}
	line := textStyle.Render("Focus ") + titleStyle.Render(duration(f.TodayMinutes))
	if f.GoalMinutes != nil {
		line += faintStyle.Render(" of "+duration(*f.GoalMinutes)) + "  " + bar(f.TodayMinutes, *f.GoalMinutes, 20, liveBar)
	}
	if f.Running != nil && f.Running.End.After(a.now) {
		line += "  " + liveStyle.Render("● "+clock(f.Running.End.Sub(a.now).Round(time.Second))+" left")
	}
	out = append(out, "", line)

	glance := []string{}
	if m := a.pages[pMail].(*mailPage); m.ready() {
		if n := m.unread(); n > 0 {
			glance = append(glance, liveStyle.Render(plural(n, "unread email")))
		} else {
			glance = append(glance, faintStyle.Render("Inbox clear"))
		}
	}
	if s := a.pages[pSites].(*sitesPage); s.ready() {
		glance = append(glance, s.summary())
	}
	if s := a.pages[pServer].(*serverPage); s.ready() {
		glance = append(glance, s.summary())
	}
	if u := a.pages[pUsage].(*usagePage); u.ready() {
		if line := u.claudeLine(); line != "" {
			glance = append(glance, line)
		}
	}
	if len(glance) > 0 {
		out = append(out, "", section("At a glance"))
		for _, g := range glance {
			out = append(out, faintStyle.Render("· ")+g)
		}
	}
	return p.sc.view(strings.Join(out, "\n"), height)
}

type focusPage struct {
	state
	f      Focus
	choice int
}

func (p *focusPage) name() string         { return "Focus" }
func (p *focusPage) every() time.Duration { return 15 * time.Second }

func (p *focusPage) running(now time.Time) bool {
	return p.f.Running != nil && p.f.Running.End.After(now)
}

func (p *focusPage) lengths() []int {
	if len(p.f.Lengths) > 0 {
		return p.f.Lengths
	}
	return lengths
}

func (p *focusPage) hints() []hint {
	if p.f.Running != nil && p.f.Running.End.After(time.Now()) {
		return []hint{{"x", "stop"}}
	}
	return []hint{{"← →", "length"}, {"enter", "start"}}
}

func (p *focusPage) badge() (string, lipgloss.Style) {
	if p.f.Running != nil {
		if left := time.Until(p.f.Running.End); left > 0 {
			return fmt.Sprintf("%dm", int(math.Ceil(left.Minutes()))), liveStyle
		}
	}
	return "", plain
}

func (p *focusPage) load(c *Client) tea.Cmd {
	if !p.start() {
		return nil
	}
	return fetch(c.Focus)
}

func (p *focusPage) loaded(v any, err error) {
	if err == nil {
		p.f = v.(Focus)
	}
	p.done(err)
}

func (p *focusPage) key(a *app, k string) (tea.Cmd, bool) {
	ls := p.lengths()
	switch k {
	case "left", "h":
		p.choice = (p.choice + len(ls) - 1) % len(ls)
	case "right", "l":
		p.choice = (p.choice + 1) % len(ls)
	case "enter":
		if p.running(a.now) {
			return nil, true
		}
		minutes := ls[min(p.choice, len(ls)-1)]
		return a.act(fmt.Sprintf("Starting %d min focus, the Mac picks it up within 15 s", minutes), []int{pFocus}, func() error {
			_, err := a.c.StartFocus(minutes)
			return err
		}), true
	case "x":
		if !p.running(a.now) && p.f.Pending == nil {
			return nil, true
		}
		if !a.armed("x", "", "stop focus") {
			return nil, true
		}
		return a.act("Stopping focus", []int{pFocus}, func() error {
			_, err := a.c.StopFocus()
			return err
		}), true
	default:
		return nil, false
	}
	return nil, true
}

func (p *focusPage) view(a *app, width, height int) string {
	f := p.f
	out := []string{""}
	if p.running(a.now) {
		total := f.Running.End.Sub(f.Running.Start)
		left := f.Running.End.Sub(a.now).Round(time.Second)
		done := float64(total-left) / float64(total)
		out = append(out,
			liveStyle.Bold(true).Render("Focusing")+faintStyle.Render(fmt.Sprintf("  %d min session · ends %s", f.Running.PlannedMinutes, f.Running.End.Local().Format("15:04"))),
			"",
			lipgloss.NewStyle().Foreground(ink).Bold(true).Render(bigClock(clock(left))),
			"",
			fbar(done, min(width-4, 48), liveBar),
		)
	} else {
		out = append(out, titleStyle.Render("Not focusing"), "")
		ls := p.lengths()
		chips := []string{}
		for i, m := range ls {
			label := fmt.Sprintf(" %d min ", m)
			if m >= 60 && m%60 == 0 {
				label = fmt.Sprintf(" %d h ", m/60)
			}
			if i == p.choice {
				chips = append(chips, lipgloss.NewStyle().Foreground(lipgloss.Color("#ffffff")).Background(liveBar).Bold(true).Render(label))
			} else {
				chips = append(chips, textStyle.Render(label))
			}
		}
		out = append(out, strings.Join(chips, "  "), "", faintStyle.Render("enter starts focus on your Mac"))
	}

	out = append(out, "", section("Today"))
	line := titleStyle.Render(duration(f.TodayMinutes)) + faintStyle.Render(fmt.Sprintf(" in %s", plural(f.SessionsToday, "session")))
	if f.GoalMinutes != nil {
		line += faintStyle.Render(" · goal "+duration(*f.GoalMinutes)) + "  " + bar(f.TodayMinutes, *f.GoalMinutes, 24, liveBar)
	}
	out = append(out, line)
	if f.Streak > 1 {
		out = append(out, faintStyle.Render(fmt.Sprintf("%d-day streak", f.Streak)))
	}
	out = append(out, "")
	if f.Pending != nil {
		out = append(out, skyStyle.Render("Waiting for the Mac to "+*f.Pending+" focus"))
	}
	out = append(out, macLine(f))
	return strings.Join(out, "\n")
}

var digits = map[rune][3]string{
	'0': {"█▀█", "█ █", "▀▀▀"}, '1': {" ▀█", "  █", "  ▀"}, '2': {"▀▀█", "█▀▀", "▀▀▀"},
	'3': {"▀▀█", " ▀█", "▀▀▀"}, '4': {"█ █", "▀▀█", "  ▀"}, '5': {"█▀▀", "▀▀█", "▀▀▀"},
	'6': {"█▀▀", "█▀█", "▀▀▀"}, '7': {"▀▀█", "  █", "  ▀"}, '8': {"█▀█", "█▀█", "▀▀▀"},
	'9': {"█▀█", "▀▀█", "▀▀▀"}, ':': {" ", "▀", "▀"},
}

func bigClock(s string) string {
	rows := [3][]string{}
	for _, r := range s {
		g, ok := digits[r]
		if !ok {
			continue
		}
		for i := range 3 {
			rows[i] = append(rows[i], g[i])
		}
	}
	return strings.Join(rows[0], " ") + "\n" + strings.Join(rows[1], " ") + "\n" + strings.Join(rows[2], " ")
}

type tasksPage struct {
	state
	tasks    []Task
	showDone bool
	filter   string
	l        list
	top      int
	shown    []Task
	selID    string
}

func (p *tasksPage) name() string         { return "Tasks" }
func (p *tasksPage) every() time.Duration { return 2 * time.Minute }

func (p *tasksPage) hints() []hint {
	return []hint{{"a", "add"}, {"x", "done"}, {"e", "rename"}, {"d", "delete"}, {"/", "filter"}}
}

func (p *tasksPage) badge() (string, lipgloss.Style) {
	overdue, today := 0, 0
	for _, t := range p.tasks {
		switch t.Group {
		case "overdue":
			overdue++
		case "today":
			today++
		}
	}
	if overdue > 0 {
		return fmt.Sprint(overdue + today), signalStyle
	}
	if today > 0 {
		return fmt.Sprint(today), textStyle
	}
	return "", plain
}

func (p *tasksPage) load(c *Client) tea.Cmd {
	if !p.start() {
		return nil
	}
	return fetch(c.Tasks)
}

func (p *tasksPage) loaded(v any, err error) {
	if err == nil {
		p.tasks = v.([]Task)
	}
	p.done(err)
}

func (p *tasksPage) matches(t Task, q string) bool {
	return q == "" || strings.Contains(strings.ToLower(t.Text), q) || (t.Project != nil && strings.Contains(strings.ToLower(*t.Project), q))
}

func (p *tasksPage) selected() *Task {
	if p.l.sel < len(p.shown) {
		return &p.shown[p.l.sel]
	}
	return nil
}

func (p *tasksPage) key(a *app, k string) (tea.Cmd, bool) {
	if p.l.key(k, len(p.shown), 10) {
		if t := p.selected(); t != nil {
			p.selID = t.ID
		}
		return nil, true
	}
	t := p.selected()
	switch k {
	case "a", "n":
		return a.ask("New task", "", prompt{submit: func(a *app, value string) tea.Cmd {
			return a.act("Added "+truncate(value, 50), []int{pTasks, pToday}, func() error {
				_, err := a.c.AddTask(value)
				return err
			})
		}}), true
	case "/":
		return a.ask("Filter", p.filter, prompt{live: func(a *app, value string) {
			p.filter = value
			p.l.sel = 0
		}}), true
	case "D":
		p.showDone = !p.showDone
		return nil, true
	case "esc":
		if p.filter != "" {
			p.filter = ""
			return nil, true
		}
		return nil, false
	}
	if t == nil {
		return nil, false
	}
	task := *t
	switch k {
	case "x", "enter", " ":
		label := "Done  " + truncate(task.Text, 50)
		if task.Done {
			label = "Reopened  " + truncate(task.Text, 50)
		}
		for i := range p.tasks {
			if p.tasks[i].ID == task.ID {
				p.tasks[i].Done = !task.Done
			}
		}
		return a.act(label, []int{pTasks, pToday}, func() error {
			_, err := a.c.SetDone(task.ID, !task.Done)
			return err
		}), true
	case "e":
		return a.ask("Rename", task.Text, prompt{submit: func(a *app, value string) tea.Cmd {
			return a.act("Renamed", []int{pTasks, pToday}, func() error {
				_, err := a.c.RenameTask(task.ID, value)
				return err
			})
		}}), true
	case "d", "delete":
		if !a.armed("d", task.ID, "delete “"+truncate(task.Text, 40)+"”") {
			return nil, true
		}
		p.tasks = slices.DeleteFunc(p.tasks, func(x Task) bool { return x.ID == task.ID })
		return a.act("Deleted  "+truncate(task.Text, 50), []int{pTasks, pToday}, func() error {
			return a.c.DeleteTask(task.ID)
		}), true
	}
	return nil, false
}

func (p *tasksPage) view(a *app, width, height int) string {
	q := strings.ToLower(p.filter)
	p.shown = p.shown[:0]
	for _, g := range groups {
		if g.key == "done" && !p.showDone {
			continue
		}
		for _, t := range p.tasks {
			if t.Group == g.key && p.matches(t, q) {
				p.shown = append(p.shown, t)
			}
		}
	}
	if i := slices.IndexFunc(p.shown, func(t Task) bool { return t.ID == p.selID }); i >= 0 {
		p.l.sel = i
	}
	p.l.clamp(len(p.shown))
	if t := p.selected(); t != nil {
		p.selID = t.ID
	}
	lines := []string{""}
	focus := 0
	n := 0
	for _, g := range groups {
		if g.key == "done" && !p.showDone {
			continue
		}
		var rows []Task
		for _, t := range p.tasks {
			if t.Group != g.key {
				continue
			}
			if !p.matches(t, q) {
				continue
			}
			rows = append(rows, t)
		}
		if len(rows) == 0 {
			continue
		}
		if len(lines) > 1 {
			lines = append(lines, "")
		}
		head := headStyle
		if g.key == "overdue" {
			head = signalHead
		}
		lines = append(lines, " "+head.Render(g.title)+faintStyle.Render(fmt.Sprintf("  %d", len(rows))))
		for _, t := range rows {
			if n == p.l.sel {
				focus = len(lines)
			}
			lines = append(lines, taskRow(t, width, n == p.l.sel))
			n++
		}
	}
	if len(p.shown) == 0 {
		msg := "Nothing to do. Press a to add a task."
		if q != "" {
			msg = "No task matches “" + p.filter + "”."
		}
		lines = append(lines, faintStyle.Render(msg))
	}
	top := []string{"", taskHead(width)}
	if p.filter != "" {
		top = append(top, " "+faintStyle.Render("filter: ")+textStyle.Render(p.filter)+faintStyle.Render("  · esc to clear"))
	}
	if !p.showDone {
		done := 0
		for _, t := range p.tasks {
			if t.Done {
				done++
			}
		}
		if done > 0 {
			lines = append(lines, "", faintStyle.Render(plural(done, "task")+" done today · D to show"))
		}
	}
	body := window(lines, focus, height-len(top), &p.top)
	return strings.Join(append(top, body), "\n")
}

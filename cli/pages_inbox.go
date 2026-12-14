package main

import (
	"fmt"
	"os"
	"os/exec"
	"slices"
	"strings"
	"time"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
)

type editedMsg struct {
	id     string
	path   string
	before string
	err    error
}

func editInEditor(id, body string) tea.Cmd {
	f, err := os.CreateTemp("", "i-note-*.md")
	if err != nil {
		return func() tea.Msg { return editedMsg{err: err} }
	}
	_, _ = f.WriteString(body)
	_ = f.Close()
	editor := os.Getenv("VISUAL")
	if editor == "" {
		editor = os.Getenv("EDITOR")
	}
	if editor == "" {
		editor = "vi"
	}
	cmd := exec.Command("sh", "-c", editor+` "$1"`, "sh", f.Name())
	return tea.ExecProcess(cmd, func(err error) tea.Msg {
		return editedMsg{id: id, path: f.Name(), before: body, err: err}
	})
}

type notesPage struct {
	state
	notes   []Note
	filter  string
	l       list
	top     int
	shown   []Note
	reading bool
	sc      scroller
	selID   string
}

func (p *notesPage) name() string                    { return "Notes" }
func (p *notesPage) every() time.Duration            { return 2 * time.Minute }
func (p *notesPage) badge() (string, lipgloss.Style) { return "", plain }

func (p *notesPage) hints() []hint {
	if p.reading {
		return []hint{{"j/k", "scroll"}, {"e", "edit"}, {"esc", "back"}}
	}
	return []hint{{"enter", "read"}, {"a", "new"}, {"e", "edit"}, {"d", "delete"}, {"/", "filter"}}
}

func (p *notesPage) load(c *Client) tea.Cmd {
	if !p.start() {
		return nil
	}
	return fetch(c.Notes)
}

func (p *notesPage) loaded(v any, err error) {
	if err == nil {
		p.notes = v.([]Note)
	}
	p.done(err)
}

func (p *notesPage) edited(a *app, msg editedMsg) tea.Cmd {
	if msg.path != "" {
		defer os.Remove(msg.path)
	}
	if msg.err != nil {
		a.flash("Editor: "+msg.err.Error(), true)
		return nil
	}
	data, err := os.ReadFile(msg.path)
	if err != nil {
		a.flash(err.Error(), true)
		return nil
	}
	text := strings.TrimRight(string(data), "\n")
	if strings.TrimSpace(text) == "" || text == strings.TrimRight(msg.before, "\n") {
		a.flash("No changes", false)
		return nil
	}
	if msg.id == "" {
		return a.act("Added note", []int{pNotes}, func() error {
			_, err := a.c.AddNote(text)
			return err
		})
	}
	for i := range p.notes {
		if p.notes[i].ID == msg.id {
			p.notes[i].Body = text
		}
	}
	return a.act("Saved note", []int{pNotes}, func() error {
		_, err := a.c.SaveNote(msg.id, text)
		return err
	})
}

func (p *notesPage) key(a *app, k string) (tea.Cmd, bool) {
	if p.reading {
		switch k {
		case "esc", "backspace", "h", "left":
			p.reading = false
			return nil, true
		case "e":
			if n := p.current(); n != nil {
				return editInEditor(n.ID, n.Body), true
			}
		}
		return nil, p.sc.key(k)
	}
	if p.l.key(k, len(p.shown), 10) {
		if n := p.current(); n != nil {
			p.selID = n.ID
		}
		return nil, true
	}
	switch k {
	case "a", "n":
		return editInEditor("", ""), true
	case "/":
		return a.ask("Filter", p.filter, prompt{live: func(a *app, value string) {
			p.filter = value
			p.l.sel = 0
		}}), true
	case "esc":
		if p.filter != "" {
			p.filter = ""
			return nil, true
		}
		return nil, false
	}
	n := p.current()
	if n == nil {
		return nil, false
	}
	note := *n
	switch k {
	case "enter", "l", "right":
		p.reading = true
		p.sc.top = 0
		return nil, true
	case "e":
		return editInEditor(note.ID, note.Body), true
	case "d", "delete":
		if !a.armed("d", note.ID, "delete “"+truncate(note.Title, 40)+"”") {
			return nil, true
		}
		p.notes = slices.DeleteFunc(p.notes, func(x Note) bool { return x.ID == note.ID })
		return a.act("Deleted note  "+truncate(note.Title, 40), []int{pNotes}, func() error {
			return a.c.DeleteNote(note.ID)
		}), true
	}
	return nil, false
}

func (p *notesPage) current() *Note {
	if p.l.sel < len(p.shown) {
		return &p.shown[p.l.sel]
	}
	return nil
}

func noteParts(body string) (string, string) {
	lines := strings.SplitN(strings.TrimSpace(body), "\n", 2)
	rest := ""
	if len(lines) > 1 {
		rest = strings.TrimSpace(lines[1])
	}
	return lines[0], rest
}

func (p *notesPage) view(a *app, width, height int) string {
	q := strings.ToLower(p.filter)
	p.shown = p.shown[:0]
	for _, n := range p.notes {
		if q == "" || strings.Contains(strings.ToLower(n.Body), q) {
			p.shown = append(p.shown, n)
		}
	}
	if i := slices.IndexFunc(p.shown, func(n Note) bool { return n.ID == p.selID }); i >= 0 {
		p.l.sel = i
	}
	p.l.clamp(len(p.shown))
	if n := p.current(); n != nil {
		p.selID = n.ID
	}

	if p.reading {
		n := p.current()
		if n == nil {
			p.reading = false
		} else {
			title, rest := noteParts(n.Body)
			text := "\n" + titleStyle.Render(title) + "  " + faintStyle.Render(agoAt(n.UpdatedAt, a.now)) + "\n\n" +
				lipgloss.NewStyle().Foreground(ink).Width(min(width-2, 90)).Render(rest)
			return p.sc.view(text, height)
		}
	}

	if len(p.shown) == 0 {
		msg := "No notes yet. Press a to write one."
		if q != "" {
			msg = "No note matches “" + p.filter + "”."
		}
		return "\n" + faintStyle.Render(msg)
	}

	listWidth := width
	if width >= 80 {
		listWidth = min(40, width/2)
	}
	lines := []string{""}
	focus := 0
	for i, n := range p.shown {
		sel := i == p.l.sel
		if sel {
			focus = len(lines)
		}
		title := textStyle.Render(truncate(n.Title, listWidth-12))
		if sel {
			title = pickStyle.Render(truncate(n.Title, listWidth-12))
		}
		when := faintStyle.Render(agoAt(n.UpdatedAt, a.now))
		gap := max(2, listWidth-2-lipgloss.Width(title)-lipgloss.Width(when))
		lines = append(lines, selRow(sel, title+strings.Repeat(" ", gap)+when))
	}
	top := []string{}
	if p.filter != "" {
		top = append(top, faintStyle.Render("filter: ")+textStyle.Render(p.filter)+faintStyle.Render("  · esc to clear"))
	}
	left := strings.Join(append(top, window(lines, focus, height-len(top), &p.top)), "\n")
	if listWidth == width {
		return left
	}
	n := p.current()
	_, rest := noteParts(n.Body)
	previewWidth := width - listWidth - 4
	preview := "\n" + lipgloss.NewStyle().Foreground(faint).Width(previewWidth).MaxHeight(height-2).Render(rest)
	return lipgloss.JoinHorizontal(lipgloss.Top, lipgloss.NewStyle().Width(listWidth).Render(left), "    ", preview)
}

type linksPage struct {
	state
	d      Links
	filter string
	l      list
	top    int
	shown  []Link
}

func (p *linksPage) name() string                    { return "Links" }
func (p *linksPage) every() time.Duration            { return 10 * time.Minute }
func (p *linksPage) badge() (string, lipgloss.Style) { return "", plain }
func (p *linksPage) hints() []hint {
	return []hint{{"enter", "open"}, {"/", "filter"}}
}

func (p *linksPage) load(c *Client) tea.Cmd {
	if !p.start() {
		return nil
	}
	return fetch(c.Links)
}

func (p *linksPage) loaded(v any, err error) {
	if err == nil {
		p.d = v.(Links)
	}
	p.done(err)
}

func (p *linksPage) key(a *app, k string) (tea.Cmd, bool) {
	if p.l.key(k, len(p.shown), 10) {
		return nil, true
	}
	switch k {
	case "/":
		return a.ask("Filter", p.filter, prompt{live: func(a *app, value string) {
			p.filter = value
			p.l.sel = 0
		}}), true
	case "esc":
		if p.filter != "" {
			p.filter = ""
			return nil, true
		}
	case "enter", "o":
		if p.l.sel < len(p.shown) {
			return openURL(p.shown[p.l.sel].URL), true
		}
	}
	return nil, false
}

func hostOf(raw string) string {
	s := strings.TrimPrefix(strings.TrimPrefix(raw, "https://"), "http://")
	s = strings.TrimPrefix(s, "www.")
	if i := strings.IndexAny(s, "/?#"); i >= 0 {
		s = s[:i]
	}
	return s
}

func (p *linksPage) view(a *app, width, height int) string {
	q := strings.ToLower(p.filter)
	type group struct {
		name  string
		links []Link
	}
	var order []*group
	byName := map[string]*group{}
	for _, l := range p.d.Links {
		if q != "" && !strings.Contains(strings.ToLower(l.Title+" "+l.URL), q) {
			continue
		}
		name := "Other"
		if l.Category != nil && *l.Category != "" {
			name = *l.Category
		}
		if l.Source == "chrome" {
			name = "Chrome bookmarks"
		}
		g := byName[name]
		if g == nil {
			g = &group{name: name}
			byName[name] = g
			order = append(order, g)
		}
		g.links = append(g.links, l)
	}
	p.shown = p.shown[:0]
	lines := []string{""}
	focus := 0
	for _, g := range order {
		if len(lines) > 1 {
			lines = append(lines, "")
		}
		lines = append(lines, section(g.name, fmt.Sprintf("  %d", len(g.links))))
		for _, l := range g.links {
			sel := len(p.shown) == p.l.sel
			if sel {
				focus = len(lines)
			}
			host := faintStyle.Render(hostOf(l.URL))
			title := textStyle.Render(truncate(l.Title, max(10, width-lipgloss.Width(host)-6)))
			if sel {
				title = pickStyle.Render(truncate(l.Title, max(10, width-lipgloss.Width(host)-6)))
			}
			lines = append(lines, selRow(sel, title+"  "+host))
			p.shown = append(p.shown, l)
		}
	}
	p.l.clamp(len(p.shown))
	if len(p.shown) == 0 {
		lines = append(lines, faintStyle.Render("No links match “"+p.filter+"”."))
	}
	top := []string{}
	if p.filter != "" {
		top = append(top, faintStyle.Render("filter: ")+textStyle.Render(p.filter)+faintStyle.Render("  · esc to clear"))
	}
	return strings.Join(append(top, window(lines, focus, height-len(top), &p.top)), "\n")
}

type openedMsg struct {
	m   MailMessage
	err error
}

type mailPage struct {
	state
	box     Mailbox
	folder  string
	query   string
	l       list
	top     int
	reading *MailMessage
	opening bool
	sc      scroller
}

func (p *mailPage) name() string         { return "Mail" }
func (p *mailPage) every() time.Duration { return 2 * time.Minute }

func (p *mailPage) unread() int {
	for _, f := range p.box.Folders {
		if f.Role != nil && *f.Role == "inbox" {
			return f.Unread
		}
	}
	return 0
}

func (p *mailPage) badge() (string, lipgloss.Style) {
	if n := p.unread(); n > 0 {
		return fmt.Sprint(n), signalStyle
	}
	return "", plain
}

func (p *mailPage) hints() []hint {
	if p.reading != nil {
		return []hint{{"j/k", "scroll"}, {"esc", "back"}}
	}
	return []hint{{"enter", "read"}, {"← →", "folder"}, {"/", "search"}}
}

func (p *mailPage) load(c *Client) tea.Cmd {
	if !p.start() {
		return nil
	}
	folder, query := p.folder, p.query
	return fetch(func() (Mailbox, error) { return c.Mailbox(folder, query) })
}

func (p *mailPage) loaded(v any, err error) {
	if err == nil {
		p.box = v.(Mailbox)
		p.folder = p.box.Listing.Folder.Path
		p.l.clamp(len(p.box.Listing.Messages))
	}
	p.done(err)
}

func (p *mailPage) opened(a *app, msg openedMsg) {
	p.opening = false
	if msg.err != nil {
		a.flash(msg.err.Error(), true)
		return
	}
	p.reading = &msg.m
	p.sc.top = 0
	for i, m := range p.box.Listing.Messages {
		if m.UID == msg.m.UID && !m.Seen {
			p.box.Listing.Messages[i].Seen = true
			for j := range p.box.Folders {
				if p.box.Folders[j].Path == p.folder && p.box.Folders[j].Unread > 0 {
					p.box.Folders[j].Unread--
				}
			}
		}
	}
}

func (p *mailPage) switchFolder(a *app, step int) tea.Cmd {
	fs := p.box.Folders
	if len(fs) == 0 {
		return nil
	}
	i := slices.IndexFunc(fs, func(f Folder) bool { return f.Path == p.folder })
	p.folder = fs[(i+step+len(fs))%len(fs)].Path
	p.l = list{}
	p.top = 0
	return a.loadPage(pMail)
}

func (p *mailPage) key(a *app, k string) (tea.Cmd, bool) {
	if p.reading != nil {
		switch k {
		case "esc", "backspace", "h", "left":
			p.reading = nil
			return nil, true
		}
		return nil, p.sc.key(k)
	}
	msgs := p.box.Listing.Messages
	if p.l.key(k, len(msgs), 10) {
		return nil, true
	}
	switch k {
	case "left", "h":
		return p.switchFolder(a, -1), true
	case "right", "l":
		return p.switchFolder(a, 1), true
	case "/":
		return a.ask("Search mail", p.query, prompt{submit: func(a *app, value string) tea.Cmd {
			p.query = value
			p.l = list{}
			return a.loadPage(pMail)
		}}), true
	case "esc":
		if p.query != "" {
			p.query = ""
			p.l = list{}
			return a.loadPage(pMail), true
		}
	case "enter":
		if p.l.sel < len(msgs) && !p.opening {
			p.opening = true
			folder, uid := p.folder, msgs[p.l.sel].UID
			c := a.c
			return func() tea.Msg {
				m, err := c.Message(folder, uid)
				return openedMsg{m: m, err: err}
			}, true
		}
	}
	return nil, false
}

func mailDate(stamp string, now time.Time) string {
	t, err := time.Parse(time.RFC3339, stamp)
	if err != nil {
		return ""
	}
	t = t.Local()
	switch {
	case t.YearDay() == now.YearDay() && t.Year() == now.Year():
		return t.Format("15:04")
	case now.Sub(t) < 6*24*time.Hour:
		return t.Format("Mon")
	case t.Year() == now.Year():
		return t.Format("2 Jan")
	}
	return t.Format("2 Jan 06")
}

func (p *mailPage) view(a *app, width, height int) string {
	if m := p.reading; m != nil {
		head := []string{"", titleStyle.Render(m.Subject)}
		from := textStyle.Render(m.From.Label())
		if m.From.Name != "" {
			from += faintStyle.Render(" <" + m.From.Address + ">")
		}
		head = append(head, from+faintStyle.Render("  ·  "+mailDate(m.Date, a.now)))
		if len(m.To) > 0 {
			to := []string{}
			for _, x := range m.To {
				to = append(to, x.Label())
			}
			head = append(head, faintStyle.Render("to "+strings.Join(to, ", ")))
		}
		if len(m.Attachments) > 0 {
			names := []string{}
			for _, x := range m.Attachments {
				names = append(names, x.Filename+" ("+fmtBytes(x.Size)+")")
			}
			head = append(head, skyStyle.Render("attached  "+strings.Join(names, ", ")))
		}
		body := lipgloss.NewStyle().Foreground(ink).Width(min(width-2, 90)).Render(strings.TrimSpace(m.Text))
		return p.sc.view(strings.Join(head, "\n")+"\n\n"+body, height)
	}

	tabs := []string{}
	for _, f := range p.box.Folders {
		if f.Total == 0 && f.Path != p.folder && (f.Role == nil || *f.Role != "inbox") {
			continue
		}
		label := f.Name
		if f.Unread > 0 {
			label += fmt.Sprintf(" %d", f.Unread)
		}
		if f.Path == p.folder {
			tabs = append(tabs, signalStyle.Bold(true).Render(label))
		} else {
			tabs = append(tabs, faintStyle.Render(label))
		}
	}
	top := []string{"", strings.Join(tabs, "   ")}
	if p.query != "" {
		top = append(top, faintStyle.Render("search: ")+textStyle.Render(p.query)+faintStyle.Render("  · esc to clear"))
	}
	top = append(top, "")

	msgs := p.box.Listing.Messages
	if len(msgs) == 0 {
		msg := "Nothing here."
		if p.query != "" {
			msg = "No messages match “" + p.query + "”."
		}
		return strings.Join(append(top, faintStyle.Render(msg)), "\n")
	}
	fromWidth := min(22, width/4)
	lines := []string{}
	for i, m := range msgs {
		sel := i == p.l.sel
		dot := " "
		if !m.Seen {
			dot = signalStyle.Render("●")
		}
		fromStyle, subjStyle := textStyle, faintStyle
		if !m.Seen || sel {
			fromStyle, subjStyle = pickStyle, textStyle
		}
		who := m.From
		if p.folderRole() == "sent" || p.folderRole() == "drafts" {
			if len(m.To) > 0 {
				who = m.To[0]
			}
		}
		date := faintStyle.Render(mailDate(m.Date, a.now))
		from := fromStyle.Render(lipgloss.NewStyle().Width(fromWidth).Render(truncate(who.Label(), fromWidth-1)))
		room := max(10, width-fromWidth-lipgloss.Width(date)-8)
		subject := m.Subject
		if subject == "" {
			subject = "(no subject)"
		}
		subj := subjStyle.Render(truncate(subject, room))
		if pre := strings.TrimSpace(m.Preview); pre != "" && lipgloss.Width(subj) < room-4 {
			subj += faintStyle.Render("  " + truncate(pre, room-lipgloss.Width(subj)-2))
		}
		gap := max(1, width-4-fromWidth-lipgloss.Width(subj)-lipgloss.Width(date))
		lines = append(lines, selRow(sel, dot+" "+from+subj+strings.Repeat(" ", gap)+date))
	}
	if p.opening {
		top[len(top)-1] = faintStyle.Render("opening…")
	}
	return strings.Join(top, "\n") + "\n" + window(lines, p.l.sel, height-len(top), &p.top)
}

func (p *mailPage) folderRole() string {
	if r := p.box.Listing.Folder.Role; r != nil {
		return *r
	}
	return ""
}

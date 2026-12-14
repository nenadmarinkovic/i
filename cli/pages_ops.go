package main

import (
	"fmt"
	"math"
	"strings"
	"time"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
)

type sitesPage struct {
	state
	d   Sites
	l   list
	top int
	sc  scroller
}

func (p *sitesPage) name() string { return "Sites" }

func (p *sitesPage) every() time.Duration {
	for _, s := range p.d.Sites {
		if s.State == "deploying" {
			return 5 * time.Second
		}
	}
	return time.Minute
}

func (p *sitesPage) hints() []hint {
	return []hint{{"enter", "open site"}, {"o", "open in Dokploy"}}
}

func (p *sitesPage) counts() (bad, deploying int) {
	for _, s := range p.d.Sites {
		switch s.State {
		case "failed", "alert", "caution":
			bad++
		case "deploying":
			deploying++
		}
	}
	return
}

func (p *sitesPage) badge() (string, lipgloss.Style) {
	bad, deploying := p.counts()
	if bad > 0 {
		return fmt.Sprint(bad), signalStyle
	}
	if deploying > 0 {
		return "↻", skyStyle
	}
	return "", plain
}

func (p *sitesPage) summary() string {
	if !p.d.Configured {
		return faintStyle.Render("Dokploy isn't connected")
	}
	if p.d.Error != nil {
		return signalStyle.Render("Couldn't reach Dokploy")
	}
	bad, deploying := p.counts()
	parts := []string{}
	if bad > 0 {
		parts = append(parts, signalStyle.Render(plural(bad, "site")+" need a look"))
	}
	if deploying > 0 {
		parts = append(parts, skyStyle.Render(fmt.Sprintf("%d deploying", deploying)))
	}
	if len(parts) == 0 {
		parts = append(parts, okStyle.Render(fmt.Sprintf("All %d sites healthy", len(p.d.Sites))))
	}
	return strings.Join(parts, faintStyle.Render(" · "))
}

func (p *sitesPage) load(c *Client) tea.Cmd {
	if !p.start() {
		return nil
	}
	return fetch(c.Sites)
}

func (p *sitesPage) loaded(v any, err error) {
	if err == nil {
		p.d = v.(Sites)
		p.l.clamp(len(p.d.Sites))
	}
	p.done(err)
}

func (p *sitesPage) key(a *app, k string) (tea.Cmd, bool) {
	if p.l.key(k, len(p.d.Sites), 5) {
		p.sc.top = 0
		return nil, true
	}
	if p.l.sel >= len(p.d.Sites) {
		return nil, false
	}
	s := p.d.Sites[p.l.sel]
	switch k {
	case "enter":
		if s.URL != nil {
			return openURL(*s.URL), true
		}
		a.flash(s.Name+" has no domain", true)
		return nil, true
	case "o":
		if s.Dokploy != nil {
			return openURL(*s.Dokploy), true
		}
		return nil, true
	case "J", "shift+down":
		p.sc.top++
		return nil, true
	case "K", "shift+up":
		p.sc.top--
		return nil, true
	}
	return nil, false
}

func stateDot(state string) string {
	switch state {
	case "failed", "alert":
		return lipgloss.NewStyle().Foreground(alertBar).Render("●")
	case "caution":
		return lipgloss.NewStyle().Foreground(warnBar).Render("●")
	case "deploying":
		return lipgloss.NewStyle().Foreground(liveBar).Render("●")
	case "stopped":
		return faintStyle.Render("○")
	}
	return faintStyle.Render("●")
}

func (p *sitesPage) detail(s Site, a *app, width int) string {
	out := []string{titleStyle.Render(s.Name) + "  " + pill(s.Label, s.State)}
	if s.URL != nil {
		out = append(out, faintStyle.Render(*s.URL))
	}
	if len(s.Issues) > 0 {
		out = append(out, "")
		for _, i := range s.Issues {
			out = append(out, toneStyle(i.Tone).Render("! ")+textStyle.Render(i.Text)+faintStyle.Render("  "+strings.Join(i.Hosts, ", ")))
		}
	}
	out = append(out, "", section("Services"))
	for _, sv := range s.Services {
		line := stateDot(map[string]string{"error": "failed", "running": "deploying", "idle": "stopped"}[sv.Status]) + " " + textStyle.Render(sv.Name) + faintStyle.Render("  "+sv.Type)
		out = append(out, line)
		if d := sv.LastDeploy; d != nil {
			when := ""
			if d.At != nil {
				when = agoAt(*d.At, a.now) + "  "
			}
			title := strings.SplitN(strings.TrimSpace(d.Title), "\n", 2)[0]
			style := faintStyle
			if d.Status == "error" {
				style = signalStyle
			}
			out = append(out, "  "+style.Render(truncate(when+title, max(20, width-4))))
		}
	}
	if len(s.Domains) > 0 {
		out = append(out, "", section("Domains"))
		cols := flex(width, col{width: 14}, col{width: 9, right: true})
		out = append(out, thead(cols, "Host", "Status", "Cert")[1:])
		for _, d := range s.Domains {
			status := faintStyle.Render("—")
			switch {
			case d.Error != nil:
				status = signalStyle.Render(*d.Error)
			case d.Status != nil && *d.Status >= 500:
				status = signalStyle.Render(fmt.Sprint(*d.Status))
			case d.Status != nil:
				status = okStyle.Render(fmt.Sprint(*d.Status))
				if d.Ms != nil {
					status += faintStyle.Render(fmt.Sprintf(" %d ms", *d.Ms))
				}
			}
			cert := ""
			if d.CertDays != nil {
				style := faintStyle
				if *d.CertDays < 14 {
					style = warnStyle
				}
				if *d.CertDays < 0 {
					style = signalStyle
				}
				cert = style.Render(fmt.Sprintf("%d days", *d.CertDays))
			}
			out = append(out, cells(cols, textStyle.Render(d.Host), status, cert))
		}
	}
	return strings.Join(out, "\n")
}

func (p *sitesPage) view(a *app, width, height int) string {
	if !p.d.Configured {
		return "\n" + faintStyle.Render("Dokploy isn't connected. Set DOKPLOY_URL and DOKPLOY_API_KEY on the server.")
	}
	if p.d.Error != nil {
		return "\n" + signalStyle.Render("Couldn't reach Dokploy: ") + textStyle.Render(*p.d.Error)
	}
	if len(p.d.Sites) == 0 {
		return "\n" + faintStyle.Render("Nothing deployed.")
	}
	cols := flex(width-4, col{width: 16})
	lines := []string{"", " " + p.summary(), "", "  " + thead(cols, "Site", "Status")}
	for i, s := range p.d.Sites {
		sel := i == p.l.sel
		name := textStyle.Render(s.Name)
		if sel {
			name = pickStyle.Render(s.Name)
		}
		status := " " + faintStyle.Render(s.Label)
		if s.State != "healthy" && s.State != "" && s.State != "stopped" {
			status = pill(s.Label, s.State)
		}
		lines = append(lines, selRow(sel, stateDot(s.State)+" "+cells(cols, name, status), width))
	}
	if a.previewing {
		return window(lines, p.l.sel+4, height, &p.top)
	}
	sel := p.d.Sites[min(p.l.sel, len(p.d.Sites)-1)]
	return strings.Join(lines, "\n") + "\n\n" + p.detail(sel, a, width)
}

func (p *sitesPage) preview(a *app, width, height int) (string, string, bool) {
	if len(p.d.Sites) == 0 || !p.d.Configured || p.d.Error != nil {
		return "", "", false
	}
	sel := p.d.Sites[min(p.l.sel, len(p.d.Sites)-1)]
	return sel.Name, p.sc.view("\n"+p.detail(sel, a, width), height), true
}

type serverPage struct {
	state
	d  Server
	sc scroller
}

func (p *serverPage) name() string         { return "Server" }
func (p *serverPage) every() time.Duration { return time.Minute }
func (p *serverPage) hints() []hint        { return []hint{{"j/k", "scroll"}} }

func worstTone(fs []Finding) string {
	tone := ""
	for _, f := range fs {
		if f.Tone == "bad" {
			return "bad"
		}
		if f.Tone == "warn" {
			tone = "warn"
		}
	}
	return tone
}

func (p *serverPage) badge() (string, lipgloss.Style) {
	if len(p.d.Findings) == 0 {
		return "", plain
	}
	return fmt.Sprint(len(p.d.Findings)), toneStyle(worstTone(p.d.Findings))
}

func (p *serverPage) summary() string {
	if len(p.d.Findings) == 0 {
		return okStyle.Render("Server all fine")
	}
	return toneStyle(worstTone(p.d.Findings)).Render("Server: " + p.d.Findings[0].Text)
}

func (p *serverPage) load(c *Client) tea.Cmd {
	if !p.start() {
		return nil
	}
	return fetch(c.Server)
}

func (p *serverPage) loaded(v any, err error) {
	if err == nil {
		p.d = v.(Server)
	}
	p.done(err)
}

func (p *serverPage) key(a *app, k string) (tea.Cmd, bool) {
	return nil, p.sc.key(k)
}

func uptimeText(seconds float64) string {
	d := time.Duration(seconds) * time.Second
	days := int(d.Hours()) / 24
	if days > 0 {
		return fmt.Sprintf("%dd %dh", days, int(d.Hours())%24)
	}
	return fmt.Sprintf("%dh %dm", int(d.Hours()), int(d.Minutes())%60)
}

func meter(label string, fraction float64, detail string, warnAt, badAt float64, barWidth int) string {
	return faintStyle.Render(lipgloss.NewStyle().Width(10).Render(label)) +
		fbar(fraction, barWidth, toneColor(fraction, warnAt, badAt)) + "  " +
		titleStyle.Render(lipgloss.NewStyle().Width(5).Align(lipgloss.Right).Render(pct(fraction))) + "  " + faintStyle.Render(detail)
}

func findingsBlock(fs []Finding) []string {
	if len(fs) == 0 {
		return []string{okStyle.Render("✓ ") + textStyle.Render("Nothing needs attention")}
	}
	out := []string{section("Needs attention")}
	for _, f := range fs {
		out = append(out, toneStyle(f.Tone).Render("● ")+textStyle.Render(f.Text))
	}
	return out
}

func (p *serverPage) view(a *app, width, height int) string {
	d := p.d
	h := d.Host
	barWidth := max(10, min(30, width-40))
	out := []string{""}
	title := titleStyle.Render(h.Hostname) + faintStyle.Render("  up "+uptimeText(h.Uptime))
	if h.Local != nil {
		title += warnStyle.Render("  dev on this " + h.Local.Kind)
	}
	out = append(out, title, "")
	out = append(out, findingsBlock(d.Findings)...)

	out = append(out, "", section("Resources"))
	if h.CPU != nil {
		out = append(out, meter("CPU", *h.CPU, fmt.Sprintf("%d cores", h.Cores), 0.8, 0.95, barWidth))
	}
	if h.Memory.Total > 0 {
		used := h.Memory.Total - h.Memory.Available
		out = append(out, meter("Memory", used/h.Memory.Total, fmtBytes(used)+" of "+fmtBytes(h.Memory.Total), 0.85, 0.95, barWidth))
	}
	if h.Swap != nil && h.Swap.Total > 0 {
		used := h.Swap.Total - h.Swap.Free
		out = append(out, meter("Swap", used/h.Swap.Total, fmtBytes(used)+" of "+fmtBytes(h.Swap.Total), 2, 2, barWidth))
	}
	for _, disk := range h.Disks {
		used := 1 - disk.Free/disk.Total
		out = append(out, meter(disk.Label, used, fmtBytes(disk.Total-disk.Free)+" of "+fmtBytes(disk.Total)+", "+fmtBytes(disk.Free)+" free", 0.8, 0.9, barWidth))
	}
	if len(h.Load) == 3 {
		load := fmt.Sprintf("%.2f  %.2f  %.2f", h.Load[0], h.Load[1], h.Load[2])
		style := textStyle
		if h.Cores > 0 && h.Load[1] > float64(h.Cores) {
			style = warnStyle
		}
		out = append(out, kv("Load", style.Render(load)+faintStyle.Render("  1 · 5 · 15 min"), 10))
	}

	out = append(out, "", section("Backups"))
	b := d.Backups
	if b.Latest != nil {
		out = append(out, kv("Database", textStyle.Render(agoAt(b.Latest.At, a.now))+faintStyle.Render(fmt.Sprintf("  %s · %d kept", fmtBytes(b.Latest.Size), b.Count)), 10))
	} else {
		out = append(out, kv("Database", warnStyle.Render("none found")+faintStyle.Render("  in "+b.Dir), 10))
	}
	if hz := d.Hetzner; hz != nil && hz.OK {
		state := warnStyle.Render("off")
		if hz.Backups {
			state = okStyle.Render("on")
			if hz.LatestImage != nil {
				state += faintStyle.Render("  latest " + hz.LatestImage.Kind + " " + agoAt(hz.LatestImage.Created, a.now))
			}
		}
		out = append(out, kv("Hetzner", state, 10))
	}

	out = append(out, "", section("Docker"))
	switch dk := d.Docker; {
	case dk == nil:
		out = append(out, faintStyle.Render("Not connected"))
	case !dk.OK:
		out = append(out, warnStyle.Render("Unreachable: ")+faintStyle.Render(dk.Error))
	default:
		out = append(out, kv("Running", textStyle.Render(fmt.Sprint(dk.Running)), 10))
		for _, c := range dk.Problems {
			out = append(out, signalStyle.Render("● ")+textStyle.Render(c.Name)+faintStyle.Render("  "+c.State+", "+c.Status))
		}
		if dk.Images != nil {
			out = append(out, kv("Images", textStyle.Render(fmtBytes(dk.Images.Size))+faintStyle.Render(fmt.Sprintf(" in %d · %s unused", dk.Images.Count, fmtBytes(dk.Images.Reclaimable))), 10))
		}
		if dk.BuildCache != nil {
			out = append(out, kv("Cache", textStyle.Render(fmtBytes(dk.BuildCache.Size))+faintStyle.Render(" · "+fmtBytes(dk.BuildCache.Reclaimable)+" reclaimable"), 10))
		}
	}

	if hz := d.Hetzner; hz != nil {
		out = append(out, "", section("Machine"))
		if !hz.OK {
			out = append(out, warnStyle.Render(hz.Error))
		} else {
			plan := ""
			if hz.Type != nil {
				plan = fmt.Sprintf("%s · %d vCPU · %.0f GB RAM · %.0f GB disk", strings.ToUpper(hz.Type.Name), hz.Type.Cores, hz.Type.Memory, hz.Type.Disk)
			}
			out = append(out, kv("Server", textStyle.Render(hz.Name)+faintStyle.Render("  "+hz.Status), 10))
			if plan != "" {
				out = append(out, kv("Plan", textStyle.Render(plan), 10))
			}
			if hz.Location != nil {
				out = append(out, kv("Location", textStyle.Render(*hz.Location), 10))
			}
			if hz.IPv4 != nil {
				out = append(out, kv("IPv4", textStyle.Render(*hz.IPv4), 10))
			}
			if t := hz.Traffic; t != nil && t.Included > 0 {
				out = append(out, meter("Traffic", t.Outgoing/t.Included, fmtBytes(t.Outgoing)+" out of "+fmtBytes(t.Included), 0.8, 0.95, barWidth))
			}
			if hz.Monthly != nil {
				out = append(out, kv("Cost", textStyle.Render(money(*hz.Monthly, "EUR"))+faintStyle.Render(" a month"), 10))
			}
		}
	}
	return p.sc.view(strings.Join(out, "\n"), height)
}

type usagePage struct {
	state
	d  Usage
	sc scroller
}

func (p *usagePage) name() string         { return "Usage" }
func (p *usagePage) every() time.Duration { return 10 * time.Minute }
func (p *usagePage) hints() []hint        { return []hint{{"j/k", "scroll"}} }

func (p *usagePage) badge() (string, lipgloss.Style) {
	if len(p.d.Findings) == 0 {
		return "", plain
	}
	return fmt.Sprint(len(p.d.Findings)), toneStyle(worstTone(p.d.Findings))
}

func (p *usagePage) load(c *Client) tea.Cmd {
	if !p.start() {
		return nil
	}
	return fetch(c.Usage)
}

func (p *usagePage) loaded(v any, err error) {
	if err == nil {
		p.d = v.(Usage)
	}
	p.done(err)
}

func (p *usagePage) key(a *app, k string) (tea.Cmd, bool) {
	return nil, p.sc.key(k)
}

func (p *usagePage) claudeLine() string {
	c := p.d.Claude
	if c == nil || !c.OK {
		return ""
	}
	line := "Claude API " + money(c.Data.Month, "USD") + " this month"
	if c.Data.Budget != nil && *c.Data.Budget > 0 {
		f := c.Data.Forecast / *c.Data.Budget
		return lipgloss.NewStyle().Foreground(toneColor(f, 0.9, 1)).Render(line) + faintStyle.Render(", heading for "+money(c.Data.Forecast, "USD")+" of "+money(*c.Data.Budget, "USD"))
	}
	return textStyle.Render(line)
}

var sparks = []rune("▁▂▃▄▅▆▇█")

func sparkline(days []Spend) string {
	top := 0.0
	for _, d := range days {
		top = math.Max(top, d.Amount)
	}
	if top == 0 {
		return ""
	}
	out := []rune{}
	for _, d := range days {
		out = append(out, sparks[min(len(sparks)-1, int(d.Amount/top*float64(len(sparks)-1)+0.5))])
	}
	return string(out)
}

func readError[T any](name string, r *Read[T]) []string {
	if r != nil && !r.OK {
		return []string{warnStyle.Render(name+": ") + faintStyle.Render(r.Error)}
	}
	return nil
}

func (p *usagePage) view(a *app, width, height int) string {
	d := p.d
	barWidth := max(10, min(30, width-40))
	out := []string{""}
	out = append(out, findingsBlock(d.Findings)...)

	if c := d.Claude; c != nil {
		out = append(out, "", section("Claude API"))
		if !c.OK {
			out = append(out, readError("Claude", c)...)
		} else {
			cd := c.Data
			line := titleStyle.Render(money(cd.Month, "USD")) + faintStyle.Render(" this month · heading for ") + textStyle.Render(money(cd.Forecast, "USD"))
			out = append(out, line)
			if cd.Budget != nil && *cd.Budget > 0 {
				out = append(out, meter("Budget", cd.Month / *cd.Budget, "of "+money(*cd.Budget, "USD"), 0.8, 1, barWidth))
			}
			if s := sparkline(cd.Days); s != "" {
				out = append(out, kv("Daily", lipgloss.NewStyle().Foreground(liveBar).Render(s), 10))
			}
			for _, m := range cd.Models {
				out = append(out, kv("", textStyle.Render(lipgloss.NewStyle().Width(9).Render(money(m.Amount, "USD")))+faintStyle.Render(m.Model), 10))
			}
			if len(cd.Keys) > 0 {
				keys := []string{}
				for _, k := range cd.Keys {
					keys = append(keys, k.Name+" "+money(k.Amount, "USD"))
				}
				out = append(out, kv("Keys", faintStyle.Render(truncate(strings.Join(keys, " · "), max(20, width-12))), 10))
			}
		}
	}

	out = append(out, "", section("Hetzner"))
	total := 0.0
	if hz := d.Hetzner; hz != nil && hz.OK && hz.Monthly != nil {
		total += *hz.Monthly
		out = append(out, kv("Server", textStyle.Render(money(*hz.Monthly, "EUR")), 14))
	} else if hz != nil && !hz.OK {
		out = append(out, warnStyle.Render("Server: ")+faintStyle.Render(hz.Error))
	}
	if s := d.Storage; s != nil {
		if !s.OK {
			out = append(out, readError("Storage Box", s)...)
		}
		for _, box := range s.Data {
			cost := ""
			if box.Monthly != nil {
				total += *box.Monthly
				cost = money(*box.Monthly, "EUR")
			}
			out = append(out, kv("Storage Box", textStyle.Render(lipgloss.NewStyle().Width(9).Render(cost))+fbar(box.Used/box.Size, 14, toneColor(box.Used/box.Size, 0.8, 0.95))+faintStyle.Render("  "+fmtBytes(box.Used)+" of "+fmtBytes(box.Size)), 14))
		}
	}
	if b := d.Bucket; b != nil {
		if !b.OK {
			out = append(out, readError("Object Storage", b)...)
		} else if d.BucketMonthly != nil {
			total += *d.BucketMonthly
			out = append(out, kv("Bucket", textStyle.Render(lipgloss.NewStyle().Width(9).Render(money(*d.BucketMonthly, "EUR")))+faintStyle.Render(fmt.Sprintf("%s in %d files", fmtBytes(b.Data.Bytes), b.Data.Objects)), 14))
		}
	}
	if total > 0 {
		out = append(out, kv("Total", titleStyle.Render(money(total, "EUR"))+faintStyle.Render(" a month, excl. VAT"), 14))
	}

	if r := d.Revenue; r != nil {
		out = append(out, "", section("Stripe"))
		if !r.OK {
			out = append(out, readError("Stripe", r)...)
		} else {
			rd := r.Data
			if rd.Test {
				out = append(out, warnStyle.Render("Test mode key, sandbox numbers"))
			}
			out = append(out,
				kv("This month", titleStyle.Render(monies(rd.Month.Net))+faintStyle.Render(fmt.Sprintf(" net from %s · last month %s", plural(rd.Month.Payments, "payment"), monies(rd.LastMonth))), 14),
				kv("Subscribers", textStyle.Render(fmt.Sprint(rd.Active))+faintStyle.Render(fmt.Sprintf(" active · %s a month · +%d −%d", monies(rd.Monthly), rd.Started, rd.Canceled)), 14),
				kv("Balance", textStyle.Render(monies(rd.Available))+faintStyle.Render(" ready · "+monies(rd.Pending)+" on the way"), 14),
			)
			if rd.PastDue > 0 {
				out = append(out, warnStyle.Render(plural(rd.PastDue, "subscription")+" past due"))
			}
		}
	}

	credits := []string{}
	if v := d.Voice; v != nil {
		if !v.OK {
			credits = append(credits, readError("ElevenLabs", v)...)
		} else if v.Data.Limit > 0 {
			f := v.Data.Used / v.Data.Limit
			credits = append(credits, meter("ElevenLabs", f, fmt.Sprintf("%.0fk of %.0fk characters", v.Data.Used/1000, v.Data.Limit/1000), 0.8, 0.95, barWidth))
		}
	}
	if s := d.Speech; s != nil {
		if !s.OK {
			credits = append(credits, readError("Deepgram", s)...)
		} else {
			sum := 0.0
			for _, b := range s.Data.Balances {
				sum += b.Amount
			}
			style := textStyle
			if sum < s.Data.Low {
				style = warnStyle
			}
			credits = append(credits, kv("Deepgram", style.Render(money(sum, "USD"))+faintStyle.Render(" credit left"), 10))
		}
	}
	if m := d.Mail; m != nil {
		if !m.OK {
			credits = append(credits, readError("Brevo", m)...)
		} else {
			for _, plan := range m.Data.Plans {
				what := "email credits"
				if plan.Kind != nil && *plan.Kind == "sendLimit" {
					what = "emails a day"
				}
				credits = append(credits, kv("Brevo", textStyle.Render(fmt.Sprintf("%.0f", plan.Credits))+faintStyle.Render(" "+what+" · "+plan.Type), 10))
			}
		}
	}
	if len(credits) > 0 {
		out = append(out, "", section("Credits"))
		out = append(out, credits...)
	}

	if len(d.Dashboards) > 0 {
		out = append(out, "", section("Elsewhere", "  no usage API, check by hand"))
		for _, db := range d.Dashboards {
			out = append(out, kv(db.Name, faintStyle.Render(truncate(db.What+" · "+db.Projects, max(20, width-16))), 14))
		}
	}
	return p.sc.view(strings.Join(out, "\n"), height)
}

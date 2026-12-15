# i

A personal start page and daily organizer at **i.nenadmarinkovic.com**, for one person, behind a login, with its own mail. It opens with every new tab and reads top to bottom in a few seconds. Next to it runs **Focus**, a small macOS menu bar app that blocks distracting sites and reports focus and scroll time back to i.

## Pages

- **Today**: date, a clock, the weather in Vienna, tags for new mail and server problems, a short "Your day" summary, focus and scroll so far, the next tram departures, the most important open tasks and the first eight notes.
- **Focus**: focused time per day of the week, the running session, start and stop, a daily focus goal and a scroll budget with a streak.
- **Tasks**: one list for todos and reminders, grouped by date (Overdue, Today, Tomorrow, Later, Anytime) or by project, with priorities, repeats and plain-language dates ("pay rent fri 9:00 #home !high").
- **Notes**: sticky notes in six colours; the first line is the title, they save as you type and can be dragged into order.
- **Bookmarks**: saved bookmarks grouped by category, with search. Chrome bookmarks arrive through the i Bookmarks extension with their folders as categories, and a "Save to i" bookmarklet saves the current page from any browser.
- **Mail**: a mail client for your own address: Inbox, Drafts, Sent, Archive, Spam and Trash, search, filters, select several at once, read, reply, forward and write. It reads and sends through Migadu, so it stays in sync with the webmail and the phone.
- **Sites**: every project deployed with Dokploy, its domain, last commit, services and databases, and any domain without DNS or with an expiring certificate.
- **Server**: the Hetzner machine everything runs on: disk, memory, CPU, swap, uptime, database backups, certificates, and, when connected, Docker and Hetzner details such as plan and traffic.

Across every page: **⌘K** to jump anywhere, find a note or bookmark, add a task or note, start focus or switch theme, and a **chat** (Claude) that knows tasks, notes, focus, scroll, weather and trams, and can add, change and tick off tasks, add notes and start or stop focus.

## Around it

- **Focus (Mac)**: starts and stops focus sessions, shows the countdown in the menu bar, blocks sites through a root helper that edits a managed section of `/etc/hosts`, logs sessions and sends them to i. It also measures **Scroll**, time spent on X, Reddit, N1 and Bluesky, by checking the front browser window every few seconds while you are active. Due tasks and new mail arrive as macOS notifications through it.
- **i Bookmarks (Chrome extension)**: in `extension/`, sends Chrome bookmarks to i whenever they change, one way, using `BOOKMARKS_TOKEN`.
- **`i` CLI (Go)**: the same tasks, notes and focus from the terminal.

## How it fits together

```
Focus.app (menu bar, runs as me)
  ├─ writes end time ─▶ ~/Library/Application Support/focus/state
  │                         │ watched by launchd
  │                         ▼
  │                    focusd (root LaunchDaemon) ─▶ /etc/hosts "focus" section
  │
  ├─ sends sessions ─▶ POST /api/focus/sessions, /api/scroll/sessions
  └─ polls ──────────▶ GET /api/mac/poll (focus requests from the web, due tasks, new mail)

i CLI ───────────────▶ /api/v1

i (Next.js + SQLite, Dokploy on Hetzner)
  └─ IMAP and SMTP ──▶ Migadu (your mailbox)
```

Blocking happens on the Mac, so it keeps working when the server or the internet is down. i only ever sees timestamps, never which sites were visited. A tab that is already connected to a blocked site keeps working until it is closed, as with any domain-based blocker.

## Stack

- **Web**: Next.js 16, React 19, TypeScript, Tailwind 4, shadcn/ui (Base UI) with Hugeicons, Motion, SQLite through `node:sqlite`.
- **Look**: black and white with orange for problems and blue for new and live things, Untitled Sans throughout, light and dark themes.
- **Login**: one password, sessions stored in the database.
- **Data from outside**: Open-Meteo for weather, Wiener Linien for trams, the Dokploy and Hetzner APIs for Sites and Server, Migadu (IMAP with ImapFlow, SMTP with Nodemailer) for Mail, Claude for the chat and the daily summary.
- **Mac**: Swift and SwiftUI `MenuBarExtra`, built with Swift Package Manager.
- **CLI**: Go.
- **Hosting**: Dokploy on a Hetzner CX33 in Nuremberg. `npm run backup` writes compressed, checked copies of the database.

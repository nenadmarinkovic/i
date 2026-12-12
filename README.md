# Nenad's Dashboard

Personal start page and daily organizer at i.nenadmarinkovic.com: today and weather, focus time, tasks, notes, mail, and the sites and server it all runs on.

- `src/` — the Next.js web app
- `mac/Focus/` — the macOS menu bar app that blocks distracting sites and logs focus sessions
- `docs/about.md` — what i is and how the parts fit together

## Web

```bash
npm install
cp .env.example .env.local
npm run dev
npm test
```

`.env.example` lists every setting. In production the server refuses to start without `AUTH_SECRET` (at least 32 characters), `ADMIN_PASSWORD` and `FOCUS_TOKEN`; `TZ` defaults to `Europe/Vienna`. Sessions are stored in the database, so signing out ends that session on the server. Login allows a few failed attempts per address before pausing; behind a reverse proxy, make sure it sets `X-Forwarded-For`. Schema changes are numbered steps tracked with `PRAGMA user_version` and run once at startup.

## Backups

In production i backs up its own database once a day: about a minute after it starts, and then whenever the newest backup is a day old. It writes a compressed, integrity-checked copy to `BACKUP_DIR` (default: a `backups` folder next to the database, so on the same volume) and keeps the newest 30 (`BACKUP_KEEP`). The Server page shows when the last one was written and warns after 36 hours.

To restore, stop i, then `gunzip -c backups/i-<date>.db.gz > i.db` in the database folder and start it again.

`npm run backup` does the same by hand (it needs the `sqlite3` command) and also copies the backups with rsync to `BACKUP_REMOTE` when set.

## Sites

`/sites` lists every project in Dokploy: its domain, last commit, services and databases, and whether the last deploy worked. It reads `DOKPLOY_URL` and `DOKPLOY_API_KEY`. A domain without a DNS record or with a certificate ending in under 14 days shows on its site's row and under Needs attention.

## Mail

`/mail` is a small mail client for one mailbox, laid out like the other pages: Overview, Folders and Shortcuts on the left, the message list on the right, and New email at the top. It reads with IMAP and sends with SMTP (Migadu by default), so everything stays in sync with the webmail and other apps.

- The list shows the newest 60 messages of a folder, grouped by day, each with the start of its text; Show older emails loads 60 more. Search (`/`) asks the server and covers sender, recipients, subject and body. All/Unread and the Filter menu (with attachments, not replied, today, last 7 days) narrow what is already loaded.
- J/K or ↑↓ move through the list, Enter opens, and E, #, U, R, F and ! act on the highlighted row. Hovering a row shows Archive, Mark read/unread and Delete. Archive, spam and Trash moves show an Undo button for a few seconds.
- A message opens in a large dialog: reply (R), forward (F), mark unread (U), archive (E), report spam or move it back to Inbox (!), delete (#), J/K or ↑↓ for the next and previous one, Esc to close. Every row also has a ⋯ menu with the same actions.
- Select (X, or click an avatar) turns on checkboxes; shift-click selects a range. Use it to mark read or unread, archive, report spam or delete several messages at once. Deleting always asks first; in Trash it deletes for good.
- The Junk folder is shown as Spam. Migadu decides what goes there; i only moves messages in and out.
- New email (C) opens the composer; ⌘↵ sends. Sent mail is filed in Sent, replies mark the original as answered. Messages are plain text; forwarding does not include attachments.
- HTML mail is shown in a sandboxed frame served by `/api/mail/body` with its own strict Content-Security-Policy: no scripts, no forms, and remote images blocked until you click Load. Attachments download through `/api/mail/attachment`.
- Unread mail shows as a tag on Today and as a count next to Mail in the navigation. The Mac app shows a notification for each unread message from the last 6 hours; clicking it opens `/mail`.

Set `MAIL_USER` (the full address), `MAIL_PASSWORD` (the mailbox password) and optionally `MAIL_NAME` (the name people see). Use a password without `$` or `#`, or quote it, since `.env` files treat those specially. Optional: `MAIL_HOST`/`MAIL_PORT` (IMAP, default `imap.migadu.com:993`) and `MAIL_SMTP_HOST`/`MAIL_SMTP_PORT` (default `smtp.migadu.com:587`, using STARTTLS; port 465 uses TLS directly, but Hetzner blocks outgoing 465 and 25 on new servers).

## Server

`/server` shows the machine i runs on: disk, memory, swap, CPU and load, uptime, and when the last database backup in `BACKUP_DIR` was written. Inside a container these are still the host's numbers. More appears when it can reach it:

- **Certificates**: every HTTPS domain Dokploy knows, with days until the certificate expires (checked every few hours).
- **Docker**: running containers, any that are restarting, unhealthy or crashed in the last day, and how much images and build cache take up. Mount `/var/run/docker.sock` into the container (or set `DOCKER_SOCKET`). That socket gives full control over Docker, so only mount it if you're fine with i having that.
- **Hetzner**: plan, location, IP, traffic this month against what's included, and whether backups are on. Set `HETZNER_API_TOKEN` (a read-only token from the Cloud Console); with more than one server in the project, also `HETZNER_SERVER_ID`.

- **Memory pressure**: how much of the time programs wait for memory (from `/proc/pressure`). This, not a full swap, is the sign the server is short of memory: swap often stays full after a spike while memory is fine. Swap only warns when it's full and memory is tight too.
- **Domains**: every domain Dokploy knows is fetched every couple of minutes. One that doesn't answer or answers with a 5xx error shows as down, here and as a tag on Today.
- **Off-site backups**: the database backups sit on the same disk as the database, so the page also checks that Hetzner backups (or snapshots) are on and recent, and warns when they're off or more than 8 days old.
- **Unused Docker images**: old images from earlier deploys warn past 10 GB. Turn on Docker Cleanup in Dokploy, or run `docker image prune -a`.
- **System**: whether the server needs a restart, how many updates (and security updates) are waiting, and how much the system logs take. i runs in a container and can't see these itself, so `scripts/host-status.sh` checks them on the server and writes a small JSON file that i reads. To set it up, on the server:

  ```bash
  install -m 755 host-status.sh /usr/local/bin/i-host-status
  echo '*/30 * * * * root /usr/local/bin/i-host-status /var/lib/i-host/status.json' > /etc/cron.d/i-host-status
  /usr/local/bin/i-host-status /var/lib/i-host/status.json
  ```

  Then in Dokploy add a bind mount from `/var/lib/i-host` to `/host` (read-only) and redeploy. i reads `/host/status.json` by default; `HOST_STATUS_FILE` changes the path. It warns when a restart or security update is waiting, logs pass 2 GB, or the file is more than two days old.

Values past a limit get an orange bar and appear in the summary at the top: disk over 80%, memory over 85% or waiting on memory over 10% of the time, load above one per core, a backup older than 36 hours, a certificate under 14 days. Past the second limit (disk 90%, memory waits 30%, backup 72 hours, certificate 7 days, a site down) the text turns orange too.

## Chat

The round button at the bottom right opens a chat that knows your tasks, notes, focus and scroll time (last 28 days), the weather and tram departures. It calls Claude through `/api/chat`; set `ANTHROPIC_API_KEY` in `.env.local` (optional: `I_MODEL`, default `claude-haiku-5-5`). It can also make changes: add, change, tick off or delete tasks (deleting only when you say so), add notes, and start or stop focus on the Mac. The page refreshes after a change.

Below the weather, "Your day" sits next to Focus and Scroll and sums up what's overdue and due in the next three days, and how much you focused and scrolled today. Without a key it is one plain sentence built from the numbers; with a key the same model writes it (refreshed at most hourly, and at morning, afternoon and evening).

## Tasks, notes, goals and ⌘K

- Todos and reminders are one list, Tasks. New task (N) opens a dialog with an optional date picker, time, repeat and priority (High, Medium, Low). Typing still works: dates and times are read from the text, and `!high`, `!med`, `!low` (or `!!!`, `!!`, `!`) set the priority. ⇧↵ adds and keeps the dialog open, and `#project` sets the project. The ⋯ button on a row changes those details later. Tasks can belong to a project: pick one in the dialog or the ⋯ editor, or type `#home` (`#belgrade-trip` becomes "belgrade trip"; an existing project matches whatever the capitalisation). The Tasks page groups by date (Overdue, Today, Tomorrow, Later, Anytime) or by project, switched at the top of the list and kept in the address as `?by=project`; the Projects panel lists open counts and jumps to each. Old `/todo` and `/reminders` links redirect to `/tasks`.
- Ticking a task crosses it out where it is; it stays there until you leave the page, then sits at the bottom of its group.
- On Today, Tasks can be filtered (All, Today including overdue, Later, Anytime, Done) and by project, and searched (the search button or `/`).
- The Tasks page has a search field (`/` focuses it, Esc clears it), filters for project and priority, and a Done toggle to show or hide what's finished today.
- Notes (`/notes`) are sticky notes: plain text, the first line is the title, they save as you type, and a note you empty stays (as "Untitled") until you delete it. A new note is only kept once you type something. Each has a colour (yellow, pink, blue, green, lilac, peach) picked in the open note; new notes take the next colour. Drag notes to reorder them; the first eight are on Today, and clicking one (or Add) opens it right there, growing out of the note.
- Reminders come only from the Mac app, as macOS notifications, even when no tab is open. The Tasks page shows whether the Mac is connected.
- Tasks with a date can repeat: `every day`, `every weekday`, `every mon 9:00`, `every 1st`, `weekly`, `monthly`, `yearly`. Ticking one off creates the next one; unticking removes it again.
- Set a daily focus goal and a scroll budget at the bottom of the Focus page. Today then shows progress, a streak and how much scroll time is left.
- ⌘K (or Search in the header) opens a command palette: go to a page, find a note by any word in it, add a task or note, start or stop focus, open a link, switch theme or ask the chat.

## CLI

`cli/` is a Go command, `i`, for the same tasks, notes and focus from the terminal.

```bash
cd cli && go install .
i login
```

`i login` asks for the server address and the token: set `CLI_TOKEN` on the server (`openssl rand -hex 32`); it's separate from the Mac's `FOCUS_TOKEN`. It saves both to `~/.config/i/config.json`; `I_URL` and `I_TOKEN` override them.

```text
i                          today: weather, what's due, focus
i tasks [-d]               tasks by group (-d adds those done today)
i tasks add <text>         same parsing as quick add: "pay rent fri 9:00 #home !high"
i tasks done|undo|rm [q]   by search; without one, pick from a list
i notes                    notes, newest first
i notes show|rm [q]        print or delete one
i notes add [text]         from the arguments, stdin, or an editor
i focus [-w]               today's focus; -w shows a live countdown
i focus 25|50|120          start focus on the Mac
i focus stop
i get tasks, i set focus 25   the same commands, longer spelling
```

Every command takes `--json`. The CLI talks to `/api/v1` (`tasks`, `tasks/:id`, `notes`, `notes/:id`, `focus`, `today`) with `Authorization: Bearer $CLI_TOKEN`.

## Mac app

```bash
cd mac/Focus
./build.sh
```

The app icon is `mac/Focus/icon/AppIcon.icns`, made from the nenadmarinkovic.com logo. To redraw it: `swift icon/make-icon.swift "$PWD/icon" "$PWD/icon/AppIcon.icns"` from `mac/Focus`.

## Scroll

Focus also measures mindless browsing time ("Scroll"). Every 5 seconds it checks whether the front browser window (Chrome, Safari, Firefox and other common browsers) is on one of the tracked sites while you are active (input in the last 2 minutes), reading the page address through the Accessibility API, or the window title as a fallback. A stretch ends at your last input when you go idle, and breaks on sleep, screen lock or any gap of more than 15 seconds between checks, so time away is never counted. Open stretches are sent every minute. They are stored in `~/Library/Application Support/focus/scroll.json` and sent to `POST /api/scroll/sessions`.

It needs the Accessibility permission: choose "Allow Scroll Tracking…" in the menu, then turn Focus on in System Settings > Privacy & Security > Accessibility. `build.sh` signs with the "Focus Local Signing" certificate from the login keychain when it exists, so the permission survives rebuilds. Without it the app is signed ad hoc and the switch must be turned off and on again after each rebuild.

## Focus sync

Focus sends each finished session to i at `POST /api/focus/sessions` (bearer token, idempotent by id). Sessions it could not send are retried every 5 minutes.

Every 15 seconds it also asks `GET /api/mac/poll` for focus start and stop requests from the Focus page or ⌘K (ignored when older than 2 minutes), tasks that are due (the JSON key is still `reminders`) and unread mail from the last 6 hours. Due tasks become macOS notifications with a Done button (`POST /api/mac/reminders/done`); dated tasks without a time notify at 09:00, tasks without a date never notify, and tasks are not notified more than 6 hours late. macOS asks once for permission to show notifications.

- Server: set `FOCUS_TOKEN` (for dev in `.env.local`, made with `openssl rand -hex 32`). Optional: `DATABASE_PATH` (default `data/i.db`), `TZ` so "today" is your day, and `WEATHER_PLACE`, `WEATHER_LATITUDE`, `WEATHER_LONGITUDE` (default Vienna).
- Mac: put the same token in `~/Library/Application Support/focus/sync.json`:

  ```json
  { "url": "http://localhost:3000", "token": "..." }
  ```

  Switch `url` to `https://i.nenadmarinkovic.com` once it is deployed. Without this file, sync is off.

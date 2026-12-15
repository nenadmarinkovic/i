# Nenad's Dashboard

Personal start page and daily organizer at i.nenadmarinkovic.com: today and weather, focus time, tasks, notes, mail, the sites and server it all runs on, and what the services behind every project cost.

- `src/`: the Next.js web app
- `cli/`: `i`, the dashboard in the terminal: a full-screen app plus plain commands
- `mac/Focus/`: the Mac menu bar app that blocks distracting sites and logs focus sessions
- `docs/about.md`: what i is and how the parts fit together

Screenshots use made-up demo data.

## Web

<table>
  <tr>
    <td><img src="docs/screenshots/web-today.png" alt="The Today page in the web app"></td>
    <td><img src="docs/screenshots/web-server.png" alt="The Server page with disk, memory, CPU, backups and Docker"></td>
  </tr>
</table>

```bash
npm install
cp .env.example .env.local
npm run dev
npm test
```

`.env.example` lists every setting. In production the app won't start without `AUTH_SECRET` (32+ characters), `ADMIN_PASSWORD` and `FOCUS_TOKEN`. `TZ` defaults to `Europe/Vienna`. Login pauses after a few wrong passwords; behind a reverse proxy, make sure it sets `X-Forwarded-For`.

## CLI

<table>
  <tr>
    <td><img src="docs/screenshots/tui-sites.png" alt="Sites in the terminal app, with a preview pane"></td>
    <td><img src="docs/screenshots/tui-server.png" alt="Server health in the terminal app"></td>
  </tr>
</table>

```bash
cd cli && go install .
i login
```

`i login` asks for the server address and the token (`CLI_TOKEN` on the server, made with `openssl rand -hex 32`). It saves them to `~/.config/i/config.json`.

Plain `i` opens a full-screen app with nine sections: Today, Focus, Tasks, Notes, Bookmarks, Mail, Sites, Server and Usage. Press 1–9 or Tab to switch, j/k to move, Enter to open, / to filter, r to refresh, ? for every key and q to quit. Notes and Sites show a preview pane next to the list: p hides it, < and > resize it. Narrow terminals get tabs instead of the sidebar. Colors follow the web app: blue for focus and the current selection, orange only for problems. In Tasks, `a` adds, `x` marks done and `e` renames; in Notes, `e` edits in `$EDITOR`; in Focus, ←/→ pick a length and Enter starts.

```text
i                        full-screen app, opens on Today
i login                  save the server address and token

i today                  weather, what's due, focus
i tasks [-d]             open tasks (-d also shows ones finished today)
i tasks add <text>       add a task: "pay rent fri 9:00 #home !high"
i tasks done [search]    tick tasks off
i tasks undo [search]    reopen tasks finished today
i tasks rm [search] [-y] delete tasks (-y skips the question)
i notes                  list notes
i notes show [search]    print a whole note
i notes add [text]       add a note from text, from stdin or in $EDITOR
i notes rm [search] [-y] delete a note
i focus [-w]             focus time today (-w shows a live countdown)
i focus 25|50|120        start focus on the Mac
i focus stop             stop focus

i bookmarks              open the app on Bookmarks
i mail                   open the app on Mail
i sites                  open the app on Sites
i server                 open the app on Server
i usage                  open the app on Usage
```

Short names work too: `i t`, `i n`, `i f`, `i day`, and for the subcommands `a`/`new`, `x`/`check` (done), `reopen` (undo), `delete`/`remove` and `cat`/`open`. `i get tasks` and `i set focus 25` are the same as the plain commands. Without a search, `done`, `undo`, `rm` and `show` let you pick from a list.

`cli/demo.tape` records a GIF of the app with [VHS](https://github.com/charmbracelet/vhs): `brew install vhs`, then `cd cli && vhs demo.tape`.

Every command takes `--json`. When the output is piped, plain `i` prints today as text, and the section commands print their JSON.

## Mac app

```bash
cd mac/Focus
./install.sh
```

`install.sh` builds the app, installs it in `~/Applications`, and sets up the helper that blocks sites. `./build.sh` only builds it.

Connect it to i in `~/Library/Application Support/focus/sync.json`, using the same token as `FOCUS_TOKEN`:

```json
{ "url": "https://i.nenadmarinkovic.com", "token": "..." }
```

Without this file the app works on its own and nothing syncs.

## Backups

In production i backs up its own database once a day. It keeps the newest 30 compressed copies in `BACKUP_DIR` (default: a `backups` folder next to the database). The Server page warns when the last one is more than 36 hours old.

To restore, stop i, run `gunzip -c backups/i-<date>.db.gz > i.db` in the database folder, and start it again. `npm run backup` makes one by hand and copies it to `BACKUP_REMOTE` when set.

## Sites

`/sites` lists every Dokploy project: domain, last commit, services, databases and whether the last deploy worked. Domains without DNS or with a certificate ending soon show under Needs attention. Needs `DOKPLOY_URL` and `DOKPLOY_API_KEY`.

## Mail

`/mail` is a small mail client for one Migadu mailbox. It reads with IMAP and sends with SMTP, so it stays in sync with the webmail and the phone.

- Folders, search, All/Unread and filters, and selecting several messages to archive, mark or delete at once. Archive, spam and delete show Undo for a few seconds.
- Keyboard: J/K to move, Enter to open, R reply, F forward, E archive, # delete, U unread, C new email, ⌘↵ send.
- Drafts save on their own while you type, and closing the composer keeps the draft.
- HTML mail opens in a locked-down frame: no scripts, and remote images only after you click Load. Simple emails follow dark mode.
- The Mac app shows a notification for new mail.

Set `MAIL_USER` (the full address) and `MAIL_PASSWORD`, plus `MAIL_NAME` if you want a display name. Mail is sent on port 587, because Hetzner blocks outgoing port 465. `MAIL_SMTP_HOST`/`MAIL_SMTP_PORT` and `MAIL_HOST`/`MAIL_PORT` change the servers (default Migadu).

## Server

`/server` shows the machine i runs on: disk, memory, CPU, load, uptime and the last database backup. When it can reach them, it also shows:

- **Certificates**: days until each HTTPS certificate expires.
- **Docker**: containers, crashes, and space used by images and build cache. The host check below collects it every 30 minutes, so i never touches Docker itself. Mounting `/var/run/docker.sock` into the container makes it live instead, but that gives i full control over Docker.
- **Hetzner**: plan, monthly price, traffic and backups. Set `HETZNER_API_TOKEN` (read-only).
- **Domains**: each one is checked every couple of minutes and shows as down if it doesn't answer.
- **System**: pending restarts, updates and log size, from `scripts/host-status.sh` running on the server. It also writes `docker.json` next to `status.json` for the Docker section. To set it up there:

  ```bash
  install -m 755 host-status.sh /usr/local/bin/i-host-status
  echo '*/30 * * * * root /usr/local/bin/i-host-status /var/lib/i-host/status.json' > /etc/cron.d/i-host-status
  /usr/local/bin/i-host-status /var/lib/i-host/status.json
  ```

  Then in Dokploy mount `/var/lib/i-host` to `/host` (read-only) and redeploy.

Anything past a limit turns orange and appears in the summary at the top, for example disk over 80% or a certificate ending within 14 days.

## Usage

`/usage` shows what the paid services behind your projects cost and how much is left, so nothing stops working because a credit ran out. Each service appears once its key is set; `.env.example` lists the keys and the optional limits that turn on warnings. These keys are only for reading usage.

Results are cached for up to an hour, the page reloads itself every 15 minutes, and Refresh fetches everything again. Warnings appear under Needs attention on the page, as pills on Today and as a badge on Usage in the menu. A service that can't be reached shows as a warning too. Services without a usage API are listed as links to their dashboards.

## Chat

The round button at the bottom right opens a chat (Claude) that knows your tasks, notes, focus and scroll time, weather and trams. It can also check the server, sites and mail, add or change tasks, add notes, and start or stop focus. Set `ANTHROPIC_API_KEY` (optional: `I_MODEL`, default `claude-haiku-5-5`). The same key writes the short "Your day" summary on Today.

## Tasks, notes, goals and ⌘K

- **Tasks** holds todos and reminders in one list, grouped by date or by project. Typing works: "pay rent fri 9:00 #home !high" sets the date, time, project and priority. Tasks with a date can repeat (`every day`, `every mon 9:00`, `monthly`…).
- **Notes** are sticky notes: the first line is the title, they save as you type, and they can be dragged into order. The first eight show on Today.
- **Goals**: set a daily focus goal and a scroll budget at the bottom of the Focus page.
- **⌘K** opens a command palette: go to a page, find a note, add a task or note, start focus, switch theme or ask the chat.

## Scroll

The Mac app also measures time on distracting sites ("Scroll"). Every few seconds it checks whether the front browser window is on a tracked site while you're active. Time away, sleep and locked screens are never counted.

It needs the Accessibility permission: choose "Allow Scroll Tracking…" in the menu, then turn Focus on in System Settings → Privacy & Security → Accessibility. If the app is signed ad hoc, you have to turn that switch off and on again after each rebuild. A "Focus Local Signing" certificate in your keychain avoids that.

i keeps scroll sessions for 90 days and deletes older ones as new sessions come in. Focus sessions are kept for good. The Focus page shows this week by default; switch to the last 30 or 90 days to see both over a longer stretch.

## Focus sync

- The Mac app sends each finished focus session to i, and retries any that didn't get through.
- It keeps a connection open to i, so Focus and Stop clicked on the site, in ⌘K or in the chat reach the Mac within a second. Requests older than 2 minutes are dropped.
- Due tasks arrive as macOS notifications with a Done button. Tasks with a date but no time notify at 09:00.

## License

MIT. See [LICENSE](LICENSE).

# Nenad's Dashboard

Personal start page and daily organizer at i.nenadmarinkovic.com: today and weather, focus time, tasks, notes, mail, the sites and server it all runs on, and what the services behind every project cost.

- `src/`: the Next.js web app
- `mac/Focus/`: the Mac menu bar app that blocks distracting sites and logs focus sessions
- `cli/`: `i`, the same tasks, notes and focus from the terminal
- `docs/about.md`: what i is and how the parts fit together

## Web

```bash
npm install
cp .env.example .env.local
npm run dev
npm test
```

`.env.example` lists every setting. In production the app won't start without `AUTH_SECRET` (32+ characters), `ADMIN_PASSWORD` and `FOCUS_TOKEN`. `TZ` defaults to `Europe/Vienna`. Login pauses after a few wrong passwords; behind a reverse proxy, make sure it sets `X-Forwarded-For`.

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
- **Docker**: containers, crashes, and space used by images and build cache. Mount `/var/run/docker.sock` into the container; that gives i full control over Docker, so only do it if you're fine with that.
- **Hetzner**: plan, monthly price, traffic and backups. Set `HETZNER_API_TOKEN` (read-only).
- **Domains**: each one is checked every couple of minutes and shows as down if it doesn't answer.
- **System**: pending restarts, updates and log size, from `scripts/host-status.sh` running on the server. To set it up there:

  ```bash
  install -m 755 host-status.sh /usr/local/bin/i-host-status
  echo '*/30 * * * * root /usr/local/bin/i-host-status /var/lib/i-host/status.json' > /etc/cron.d/i-host-status
  /usr/local/bin/i-host-status /var/lib/i-host/status.json
  ```

  Then in Dokploy mount `/var/lib/i-host` to `/host` (read-only) and redeploy.

Anything past a limit turns orange and appears in the summary at the top, for example disk over 80% or a certificate ending within 14 days.

## Usage

`/usage` shows what the paid services behind all projects in `~/Development` cost and how much is left, so a project doesn't stop working because a credit ran out. Each service appears once its key is set, and a service without a key shows which variable to set. These keys are only for reading usage; the projects keep their own.

| Service | Used by | Shows | Set | Warns |
| --- | --- | --- | --- | --- |
| Claude | i, sprachenwald, CER10 vesti and zakon | Spending this month, per day, per model and per API key, and where the month is heading | `ANTHROPIC_ADMIN_KEY` | `CLAUDE_BUDGET` (dollars a month): at 80%, or when the month is heading over |
| ElevenLabs | bim, hof, home | Characters used of the plan, and when they reset | `ELEVENLABS_API_KEY` | At 80% |
| Deepgram | audio, interviews, lessons | Credit left per project | `DEEPGRAM_API_KEY` | Under `DEEPGRAM_LOW` dollars (default 5) |
| Brevo | bim, hof, home | Email and SMS credits left | `BREVO_API_KEY` | Under `BREVO_LOW` email credits (default 100) |
| Migadu | mail for all domains | Mail sent and received today and storage, per domain | `MIGADU_API_KEY` | `MIGADU_DAILY_OUT`, `MIGADU_DAILY_IN`: at 80% |
| Stripe | sprachenwald | Active subscriptions, monthly recurring revenue and balance (income, not cost) | `STRIPE_API_KEY` | — |
| Hetzner | the server | Traffic this month and the server's monthly price | `HETZNER_API_TOKEN` | At 80% of included traffic |

- **Claude** needs an Admin API key (`sk-ant-admin…`) from the Claude Console; a normal key is refused. Every project's spending shows as long as its key is in the same Console organization. Name keys after their project in the Console, because that name is what the page shows. The data runs a few hours behind.
- **Migadu** logs in with the account email from `MIGADU_USER`, or `MAIL_USER` when that's the same address. Create the key under My Account → API Keys. All domains are checked unless `MIGADU_DOMAINS` lists some, comma-separated. The API doesn't know the plan, so the daily limits have to be set by hand.
- **Stripe** only needs a restricted key with read access to balance and subscriptions. Monthly recurring revenue is before discounts and fees.

Results are cached for an hour (Migadu for 15 minutes), the page reloads itself every 15 minutes, and Refresh fetches everything again. Warnings appear under Needs attention on the page, as pills on Today and as a badge on Usage in the menu. A service that can't be reached shows as a warning too.

Mistral, Groq, Gladia, fal, Bunny Stream, Google Maps and Mapbox have no usage API worth using, so they're listed as links to their dashboards.

## Chat

The round button at the bottom right opens a chat (Claude) that knows your tasks, notes, focus and scroll time, weather and trams. It can also check the server, sites and mail, add or change tasks, add notes, and start or stop focus. Set `ANTHROPIC_API_KEY` (optional: `I_MODEL`, default `claude-haiku-5-5`). The same key writes the short "Your day" summary on Today.

## Tasks, notes, goals and ⌘K

- **Tasks** holds todos and reminders in one list, grouped by date or by project. Typing works: "pay rent fri 9:00 #home !high" sets the date, time, project and priority. Tasks with a date can repeat (`every day`, `every mon 9:00`, `monthly`…).
- **Notes** are sticky notes: the first line is the title, they save as you type, and they can be dragged into order. The first eight show on Today.
- **Goals**: set a daily focus goal and a scroll budget at the bottom of the Focus page.
- **⌘K** opens a command palette: go to a page, find a note, add a task or note, start focus, switch theme or ask the chat.

## CLI

```bash
cd cli && go install .
i login
```

`i login` asks for the server address and the token (`CLI_TOKEN` on the server, made with `openssl rand -hex 32`). It saves them to `~/.config/i/config.json`.

```text
i                    today: weather, what's due, focus
i tasks              open tasks (add, done, undo, rm)
i notes              notes (show, add, rm)
i focus 25|50|120    start focus on the Mac
i focus stop
```

Every command takes `--json`.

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

## Scroll

The Mac app also measures time on distracting sites ("Scroll"). Every few seconds it checks whether the front browser window is on a tracked site while you're active. Time away, sleep and locked screens are never counted.

It needs the Accessibility permission: choose "Allow Scroll Tracking…" in the menu, then turn Focus on in System Settings → Privacy & Security → Accessibility. If the app is signed ad hoc, you have to turn that switch off and on again after each rebuild. A "Focus Local Signing" certificate in your keychain avoids that.

## Focus sync

- The Mac app sends each finished focus session to i, and retries any that didn't get through.
- It keeps a connection open to i, so Focus and Stop clicked on the site, in ⌘K or in the chat reach the Mac within a second. Requests older than 2 minutes are dropped.
- Due tasks arrive as macOS notifications with a Done button. Tasks with a date but no time notify at 09:00.

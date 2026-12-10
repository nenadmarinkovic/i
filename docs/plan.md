# i — plan

A personal start page and daily organizer at **i.nenadmarinkovic.com**, plus a small macOS menu bar app, **Focus**, that blocks distracting sites and logs focus time to the start page.

Status: ideation, December 2026. Only for me.

## The idea

One calm page that opens with every new tab. Not a grid of widgets: a short daily briefing you can read top to bottom in five seconds. Minimal, black and white, same taste as CER10.

Sections, by how often they would be used:

1. **Today**: date, weather (Open-Meteo, free, no key), later today's calendar.
2. **Focus**: focused time today, a small bar per day of the week, the session that is running now.
3. **Todo**: a short list, fast to add to with the keyboard.
4. **Reminders**: things due at a time. Typed in plain words ("Call the bank fri 10:00", "in 2h", "tomorrow"), grouped into overdue, today, tomorrow and later.
5. **Later**: notes, links, reading list.

Open question: what should be the first thing I see in the morning? That goes at the top and gets built first.

## How we got here

### Blocking sites

- A web page cannot block other sites. It runs inside the browser sandbox. Blocking has to happen lower: the hosts file, DNS, or the operating system. A web app can only be the remote control.
- First version (in `~/Development/focus`): a root helper (`focusd`) writes a managed `focus` section into `/etc/hosts`, a localhost Node page turns it on and off. It blocks in every browser (Chrome, Firefox, Safari) and every app. Tested and working.
- Lesson: a tab that is already connected to x.com keeps working after the block starts, because the browser reuses the open connection and caches DNS. Close those tabs (or quit the browser) before starting Focus. This is true for every domain-based blocker.
- Blocking by IP with the firewall was rejected: Reddit sits on shared CDN addresses, so it would break unrelated sites.
- The porn blocker (`~/Documents/block-porn.sh`) uses its own section of `/etc/hosts` and is independent of Focus.

### Options considered

| Option | Verdict |
| --- | --- |
| Browser extension | Only one browser. Rejected: I use Chrome, Firefox and Safari. |
| Hosts file + local helper | **Chosen** for blocking. Simple, local, works offline. |
| Web app on the VPS controlling the Mac | Possible later as a remote switch. Blocking stays on the Mac. |
| Own DNS filter (AdGuard Home on Hetzner) | Blocks every device, but more to run and secure, and a single point of failure. |
| NextDNS | Same as above without running a server. Worth it if the phone is the problem. Has an API, so the Focus button could drive it later. |
| Native Network Extension content filter | The "proper" way (Cold Turkey, Opal), cuts live connections, but needs a paid Apple Developer account. Maybe later. |
| Screen Time | Built in and solid, but not a quick "focus now" button. |

### Decision

Split the work by what each part is good at:

- **Focus (Mac menu bar app)**: start and stop sessions, show the countdown in the menu bar, drive the blocking through the existing root helper, log sessions. Replaces the localhost Node page.
- **i (web app on Hetzner)**: stores and shows focus time, plus the rest of the organizer. Never sees which sites I visit, only timestamps.

Blocking stays local, so it keeps working when the server or the internet is down.

### Scroll

Focus also tracks mindless time on X, Reddit and N1, shown on the start page as **Scroll** next to Focus. It checks the front browser window every 5 seconds through the Accessibility API (works in Chrome, Safari and Firefox), counts only while I am active, and sends stretches to `POST /api/scroll/sessions`. Considered: Apple Events (no Firefox), a manual toggle (mindless time is exactly what I would forget to log), a browser extension (three browsers). Not covered: the phone.

## Architecture

```
Focus.app (menu bar, runs as me)
  ├─ writes end time ─▶ ~/Library/Application Support/focus/state
  │                         │ watched by launchd
  │                         ▼
  │                    focusd (root LaunchDaemon) ─▶ /etc/hosts "focus" section
  │
  ├─ logs sessions ──▶ ~/Library/Application Support/focus/sessions.json
  └─ syncs sessions ─▶ POST https://i.nenadmarinkovic.com/api/focus/sessions

i (Next.js on Hetzner, SQLite)
  └─ start page: today, focus, todo, reminders
```

### Focus session sync (planned contract)

`POST /api/focus/sessions`, header `Authorization: Bearer <token>`

```json
{
  "id": "uuid",
  "start": "2026-12-10T09:00:00Z",
  "end": "2026-12-10T09:25:00Z",
  "plannedMinutes": 25,
  "completed": true
}
```

Idempotent by `id`. The app marks a session synced only after a 2xx response and retries the rest later, so offline time is never lost.

Later, the server can become the single source of Focus state, so a session can also be started from the start page on any device, with the Mac app picking it up.

## Stack

- Web: Next.js 16, TypeScript, Tailwind, shadcn/ui, SQLite, on the Hetzner VPS. No Vercel.
- Login: a passkey, or Cloudflare Access in front of the whole site. It will hold contacts and todos, so it must not be public.
- Start page: Safari and Firefox can open new tabs on a URL. Chrome needs a tiny extension for new tabs, or uses it as homepage.
- Mac: Swift + SwiftUI `MenuBarExtra`, built with Swift Package Manager, no Xcode project needed.
- Look: same as CER10 (Untitled Sans and Serif web fonts from CER10, its palette, shadcn `base-nova` with Hugeicons, next-themes). Logo and favicons from nenadmarinkovic.com.

## Roadmap

1. **Focus app v1**: menu bar start and stop, countdown, local session log, today's total, open at login. Replaces the Node page.
2. **i v1**: deploy skeleton to Hetzner behind login; Today (date, weather), Focus stats from synced sessions, Todo.
3. **Sync**: Focus app posts sessions to i.
4. **Reminders**: natural-language times, overdue first.
5. **Later**: calendar, notes, start Focus from the web, maybe NextDNS for the phone, maybe a Network Extension.

# i

Personal start page and daily organizer at i.nenadmarinkovic.com: today and weather, focus time, todo, reminders.

- `src/` — the Next.js web app
- `mac/Focus/` — the macOS menu bar app that blocks distracting sites and logs focus sessions
- `docs/plan.md` — ideas, decisions and roadmap

## Web

```bash
npm install
npm run dev
```

## Chat

The round button at the bottom right opens a chat that knows your todos, reminders, focus and scroll time (last 28 days), the weather and tram departures. It calls Claude through `/api/chat`; set `ANTHROPIC_API_KEY` in `.env.local` (optional: `I_MODEL`, default `claude-opus-5-5`). It only reads data, it never changes it.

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

- Server: set `FOCUS_TOKEN` (for dev in `.env.local`, made with `openssl rand -hex 32`). Optional: `DATABASE_PATH` (default `data/i.db`), `TZ` so "today" is your day, and `WEATHER_PLACE`, `WEATHER_LATITUDE`, `WEATHER_LONGITUDE` (default Vienna).
- Mac: put the same token in `~/Library/Application Support/focus/sync.json`:

  ```json
  { "url": "http://localhost:3000", "token": "..." }
  ```

  Switch `url` to `https://i.nenadmarinkovic.com` once it is deployed. Without this file, sync is off.

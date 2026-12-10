# i

Personal start page and daily organizer at i.nenadmarinkovic.com: today and weather, focus time, todo, people.

- `src/` — the Next.js web app
- `mac/Focus/` — the macOS menu bar app that blocks distracting sites and logs focus sessions
- `docs/plan.md` — ideas, decisions and roadmap

## Web

```bash
npm install
npm run dev
```

## Mac app

```bash
cd mac/Focus
./build.sh
```

## Focus sync

Focus sends each finished session to i at `POST /api/focus/sessions` (bearer token, idempotent by id). Sessions it could not send are retried every 5 minutes.

- Server: set `FOCUS_TOKEN` (for dev in `.env.local`, made with `openssl rand -hex 32`). Optional: `DATABASE_PATH` (default `data/i.db`) and `TZ` so "today" is your day.
- Mac: put the same token in `~/Library/Application Support/focus/sync.json`:

  ```json
  { "url": "http://localhost:3000", "token": "..." }
  ```

  Switch `url` to `https://i.nenadmarinkovic.com` once it is deployed. Without this file, sync is off.

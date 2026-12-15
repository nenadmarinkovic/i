import "server-only";

import { isoDate, MAX_SESSION_MS, UUID } from "@/lib/checks";
import { db } from "@/lib/db";

export const SITES = {
  "x.com": "X",
  "reddit.com": "Reddit",
  "n1info.com": "N1",
  "bsky.app": "Bluesky",
} as const;

export type Site = keyof typeof SITES;

export type ScrollSession = {
  id: string;
  site: Site;
  start: string;
  end: string;
  running: boolean;
};

export function parseScroll(body: unknown): ScrollSession | string {
  if (typeof body !== "object" || body === null) return "body must be a JSON object";
  const { id, site, start, end, running = false } = body as Record<string, unknown>;

  if (typeof id !== "string" || !UUID.test(id)) return "id must be a UUID";
  if (typeof site !== "string" || !(site in SITES)) return `site must be one of ${Object.keys(SITES).join(", ")}`;
  const startDate = isoDate(start);
  const endDate = isoDate(end);
  if (!startDate || !endDate) return "start and end must be ISO 8601 dates";
  if (endDate < startDate) return "end must not be before start";
  if (endDate.getTime() - startDate.getTime() > MAX_SESSION_MS) return "a session can be at most 24 hours";
  if (typeof running !== "boolean") return "running must be a boolean";

  return {
    id: id.toLowerCase(),
    site: site as Site,
    start: startDate.toISOString(),
    end: endDate.toISOString(),
    running,
  };
}

const upsert = db.prepare(`
  INSERT INTO scroll_sessions (id, site, start, end, running, received_at)
  VALUES (:id, :site, :start, :end, :running, :receivedAt)
  ON CONFLICT (id) DO UPDATE SET
    site = excluded.site,
    start = excluded.start,
    end = excluded.end,
    running = excluded.running
`);

export const SCROLL_KEEP_DAYS = 90;

const KEEP_MS = SCROLL_KEEP_DAYS * 24 * 60 * 60 * 1000;

const prune = db.prepare("DELETE FROM scroll_sessions WHERE end < ?");

export function saveScroll(session: ScrollSession) {
  const now = Date.now();
  upsert.run({ ...session, running: session.running ? 1 : 0, receivedAt: new Date(now).toISOString() });
  prune.run(new Date(now - KEEP_MS).toISOString());
}

const since = db.prepare(`
  SELECT id, site, start, end, running FROM scroll_sessions
  WHERE end >= ?
  ORDER BY start
`);

export function scrollSince(date: Date): ScrollSession[] {
  return (since.all(date.toISOString()) as Array<Omit<ScrollSession, "running"> & { running: number }>).map((row) => ({
    ...row,
    running: row.running === 1,
  }));
}

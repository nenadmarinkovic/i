import "server-only";

import { db } from "@/lib/db";

export const SITES = {
  "x.com": "X",
  "reddit.com": "Reddit",
  "n1info.com": "N1",
} as const;

export type Site = keyof typeof SITES;

export type ScrollSession = {
  id: string;
  site: Site;
  start: string;
  end: string;
  running: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_LENGTH_MS = 24 * 60 * 60 * 1000;

function isoDate(value: unknown) {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseScroll(body: unknown): ScrollSession | string {
  if (typeof body !== "object" || body === null) return "body must be a JSON object";
  const { id, site, start, end, running = false } = body as Record<string, unknown>;

  if (typeof id !== "string" || !UUID.test(id)) return "id must be a UUID";
  if (typeof site !== "string" || !(site in SITES)) return `site must be one of ${Object.keys(SITES).join(", ")}`;
  const startDate = isoDate(start);
  const endDate = isoDate(end);
  if (!startDate || !endDate) return "start and end must be ISO 8601 dates";
  if (endDate < startDate) return "end must not be before start";
  if (endDate.getTime() - startDate.getTime() > MAX_LENGTH_MS) return "a session can be at most 24 hours";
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

export function saveScroll(session: ScrollSession) {
  upsert.run({ ...session, running: session.running ? 1 : 0, receivedAt: new Date().toISOString() });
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

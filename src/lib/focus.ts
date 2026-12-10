import "server-only";

import { db } from "@/lib/db";

export type FocusSession = {
  id: string;
  start: string;
  end: string;
  plannedMinutes: number;
  completed: boolean;
  running: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isoDate(value: unknown) {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseSession(body: unknown): FocusSession | string {
  if (typeof body !== "object" || body === null) return "body must be a JSON object";
  const { id, start, end, plannedMinutes, completed, running = false } = body as Record<string, unknown>;

  if (typeof id !== "string" || !UUID.test(id)) return "id must be a UUID";
  const startDate = isoDate(start);
  const endDate = isoDate(end);
  if (!startDate || !endDate) return "start and end must be ISO 8601 dates";
  if (endDate < startDate) return "end must not be before start";
  if (!Number.isInteger(plannedMinutes) || (plannedMinutes as number) < 1 || (plannedMinutes as number) > 1440) {
    return "plannedMinutes must be an integer from 1 to 1440";
  }
  if (typeof completed !== "boolean") return "completed must be a boolean";
  if (typeof running !== "boolean") return "running must be a boolean";

  return {
    id: id.toLowerCase(),
    start: startDate.toISOString(),
    end: endDate.toISOString(),
    plannedMinutes: plannedMinutes as number,
    completed,
    running,
  };
}

const upsert = db.prepare(`
  INSERT INTO focus_sessions (id, start, end, planned_minutes, completed, running, received_at)
  VALUES (:id, :start, :end, :plannedMinutes, :completed, :running, :receivedAt)
  ON CONFLICT (id) DO UPDATE SET
    start = excluded.start,
    end = excluded.end,
    planned_minutes = excluded.planned_minutes,
    completed = excluded.completed,
    running = excluded.running
`);

export function saveSession(session: FocusSession) {
  upsert.run({
    ...session,
    completed: session.completed ? 1 : 0,
    running: session.running ? 1 : 0,
    receivedAt: new Date().toISOString(),
  });
}

const since = db.prepare(`
  SELECT id, start, end, planned_minutes AS plannedMinutes, completed, running
  FROM focus_sessions
  WHERE end >= ?
  ORDER BY start
`);

type Row = Omit<FocusSession, "completed" | "running"> & { completed: number; running: number };

export function sessionsSince(date: Date): FocusSession[] {
  return (since.all(date.toISOString()) as Row[]).map((row) => ({
    ...row,
    completed: row.completed === 1,
    running: row.running === 1,
  }));
}

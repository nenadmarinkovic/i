import "server-only";

import { db } from "@/lib/db";
import { localDay } from "@/lib/dates";
import type { Priority } from "@/lib/priority";
import { nextDue, type Repeat } from "@/lib/when";

export type Reminder = { id: string; text: string; day: string; time: string | null; repeat: Repeat | null; priority: Priority; done: boolean };

const list = db.prepare(`
  SELECT id, text, due_day AS day, due_time AS time, repeat, priority, done_at AS doneAt FROM reminders
  WHERE done_at IS NULL OR done_at >= ?
  ORDER BY due_day, due_time IS NOT NULL, due_time, created_at
`);

export function reminders(doneSince: Date): Reminder[] {
  return (
    list.all(doneSince.toISOString()) as Array<{ id: string; text: string; day: string; time: string | null; repeat: Repeat | null; priority: Priority; doneAt: string | null }>
  ).map(({ doneAt, ...rest }) => ({ ...rest, done: doneAt !== null }));
}

export function addReminder(
  id: string,
  text: string,
  day: string,
  time: string | null,
  repeat: Repeat | null = null,
  priority: Priority = 0,
) {
  db.prepare("INSERT INTO reminders (id, text, due_day, due_time, repeat, priority, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    id,
    text,
    day,
    time,
    repeat,
    priority,
    new Date().toISOString(),
  );
}

export function updateReminder(id: string, day: string, time: string | null, repeat: Repeat | null, priority: Priority) {
  db.prepare("UPDATE reminders SET due_day = ?, due_time = ?, repeat = ?, priority = ? WHERE id = ?").run(day, time, repeat, priority, id);
}

const one = db.prepare("SELECT text, due_day AS day, due_time AS time, repeat, priority, next_id AS nextId FROM reminders WHERE id = ?");

export function setReminderDone(id: string, done: boolean) {
  db.exec("BEGIN");
  try {
    db.prepare("UPDATE reminders SET done_at = ? WHERE id = ?").run(done ? new Date().toISOString() : null, id);
    const row = one.get(id) as { text: string; day: string; time: string | null; repeat: Repeat | null; priority: Priority; nextId: string | null } | undefined;
    if (row?.repeat && done && !row.nextId) {
      const next = crypto.randomUUID();
      addReminder(next, row.text, nextDue(row.day, row.repeat, localDay(new Date())), row.time, row.repeat, row.priority);
      db.prepare("UPDATE reminders SET next_id = ? WHERE id = ?").run(next, id);
    }
    if (row?.nextId && !done) {
      db.prepare("DELETE FROM reminders WHERE id = ? AND done_at IS NULL").run(row.nextId);
      db.prepare("UPDATE reminders SET next_id = NULL WHERE id = ?").run(id);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function deleteReminder(id: string) {
  db.prepare("DELETE FROM reminders WHERE id = ?").run(id);
}

export function renameReminder(id: string, text: string) {
  db.prepare("UPDATE reminders SET text = ? WHERE id = ?").run(text, id);
}

export const MORNING = "09:00";

const due = db.prepare(`
  SELECT id, text, due_day AS day, due_time AS time, created_at AS createdAt FROM reminders
  WHERE done_at IS NULL AND due_day BETWEEN ? AND ?
`);

export function dueReminders(now: Date) {
  const from = new Date(now.getTime() - 6 * 3_600_000);
  const rows = due.all(localDay(from), localDay(now)) as Array<{ id: string; text: string; day: string; time: string | null; createdAt: string }>;
  return rows
    .map(({ createdAt, ...row }) => ({ ...row, createdAt, at: new Date(`${row.day}T${row.time ?? MORNING}:00`) }))
    .filter((row) => row.at <= now && row.at >= from && Date.parse(row.createdAt) < row.at.getTime())
    .map((row) => ({ id: row.id, text: row.text, day: row.day, time: row.time, at: row.at.toISOString() }));
}

export function markReminderDone(id: string) {
  const row = db.prepare("SELECT done_at AS doneAt FROM reminders WHERE id = ?").get(id) as { doneAt: string | null } | undefined;
  if (!row) return false;
  if (row.doneAt === null) setReminderDone(id, true);
  return true;
}

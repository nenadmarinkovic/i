import "server-only";

import { db } from "@/lib/db";

export type Reminder = { id: string; text: string; day: string; time: string | null; done: boolean };

const list = db.prepare(`
  SELECT id, text, due_day AS day, due_time AS time, done_at AS doneAt FROM reminders
  WHERE done_at IS NULL OR done_at >= ?
  ORDER BY due_day, due_time IS NOT NULL, due_time, created_at
`);

export function reminders(doneSince: Date): Reminder[] {
  return (
    list.all(doneSince.toISOString()) as Array<{ id: string; text: string; day: string; time: string | null; doneAt: string | null }>
  ).map(({ doneAt, ...rest }) => ({ ...rest, done: doneAt !== null }));
}

export function addReminder(id: string, text: string, day: string, time: string | null) {
  db.prepare("INSERT INTO reminders (id, text, due_day, due_time, created_at) VALUES (?, ?, ?, ?, ?)").run(
    id,
    text,
    day,
    time,
    new Date().toISOString(),
  );
}

export function setReminderDone(id: string, done: boolean) {
  db.prepare("UPDATE reminders SET done_at = ? WHERE id = ?").run(done ? new Date().toISOString() : null, id);
}

export function deleteReminder(id: string) {
  db.prepare("DELETE FROM reminders WHERE id = ?").run(id);
}

export function renameReminder(id: string, text: string) {
  db.prepare("UPDATE reminders SET text = ? WHERE id = ?").run(text, id);
}

import "server-only";

import { db } from "@/lib/db";
import { localDay } from "@/lib/dates";
import type { Priority } from "@/lib/priority";
import { nextDue, type Repeat } from "@/lib/when";

export type Task = {
  id: string;
  text: string;
  day: string | null;
  time: string | null;
  repeat: Repeat | null;
  priority: Priority;
  project: string | null;
  position: number | null;
  done: boolean;
};

export const MORNING = "09:00";

const list = db.prepare(`
  SELECT id, text, due_day AS day, due_time AS time, repeat, priority, project, position, done_at AS doneAt FROM tasks
  WHERE done_at IS NULL OR done_at >= ?
  ORDER BY due_day IS NULL, due_day, due_time IS NOT NULL, due_time, priority DESC, created_at
`);

export function tasks(doneSince: Date): Task[] {
  return (list.all(doneSince.toISOString()) as Array<Omit<Task, "done"> & { doneAt: string | null }>).map(({ doneAt, ...rest }) => ({
    ...rest,
    done: doneAt !== null,
  }));
}

export function addTask(
  id: string,
  text: string,
  day: string | null,
  time: string | null,
  repeat: Repeat | null,
  priority: Priority,
  project: string | null = null,
) {
  db.prepare("INSERT INTO tasks (id, text, due_day, due_time, repeat, priority, project, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
    id,
    text,
    day,
    day ? time : null,
    day ? repeat : null,
    priority,
    project,
    new Date().toISOString(),
  );
}

export function updateTask(id: string, day: string | null, time: string | null, repeat: Repeat | null, priority: Priority, project: string | null) {
  db.prepare("UPDATE tasks SET due_day = ?, due_time = ?, repeat = ?, priority = ?, project = ? WHERE id = ?").run(
    day,
    day ? time : null,
    day ? repeat : null,
    priority,
    project,
    id,
  );
}

const byId = db.prepare(
  "SELECT id, text, due_day AS day, due_time AS time, repeat, priority, project, position, done_at AS doneAt FROM tasks WHERE id = ?",
);

export function task(id: string): Task | null {
  const row = byId.get(id) as (Omit<Task, "done"> & { doneAt: string | null }) | undefined;
  if (!row) return null;
  const { doneAt, ...rest } = row;
  return { ...rest, done: doneAt !== null };
}

const one = db.prepare("SELECT text, due_day AS day, due_time AS time, repeat, priority, project, next_id AS nextId FROM tasks WHERE id = ?");

export function setTaskDone(id: string, done: boolean) {
  db.exec("BEGIN");
  try {
    db.prepare("UPDATE tasks SET done_at = ? WHERE id = ?").run(done ? new Date().toISOString() : null, id);
    const row = one.get(id) as
      | { text: string; day: string | null; time: string | null; repeat: Repeat | null; priority: Priority; project: string | null; nextId: string | null }
      | undefined;
    if (row?.repeat && row.day && done && !row.nextId) {
      const next = crypto.randomUUID();
      addTask(next, row.text, nextDue(row.day, row.repeat, localDay(new Date())), row.time, row.repeat, row.priority, row.project);
      db.prepare("UPDATE tasks SET next_id = ? WHERE id = ?").run(next, id);
    }
    if (row?.nextId && !done) {
      db.prepare("DELETE FROM tasks WHERE id = ? AND done_at IS NULL").run(row.nextId);
      db.prepare("UPDATE tasks SET next_id = NULL WHERE id = ?").run(id);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function deleteTask(id: string) {
  db.prepare("DELETE FROM tasks WHERE id = ?").run(id);
}

export function reorderTasks(ids: string[]) {
  const place = db.prepare("UPDATE tasks SET position = ? WHERE id = ?");
  db.exec("BEGIN");
  try {
    ids.forEach((id, index) => place.run(index, id));
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function deleteTasks(ids: string[]) {
  const remove = db.prepare("DELETE FROM tasks WHERE id = ?");
  db.exec("BEGIN");
  try {
    for (const id of ids) remove.run(id);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function renameTask(id: string, text: string) {
  db.prepare("UPDATE tasks SET text = ? WHERE id = ?").run(text, id);
}

const due = db.prepare(`
  SELECT id, text, due_day AS day, due_time AS time, created_at AS createdAt FROM tasks
  WHERE done_at IS NULL AND due_day BETWEEN ? AND ?
`);

export function dueTasks(now: Date) {
  const from = new Date(now.getTime() - 6 * 3_600_000);
  const rows = due.all(localDay(from), localDay(now)) as Array<{ id: string; text: string; day: string; time: string | null; createdAt: string }>;
  return rows
    .map((row) => ({ ...row, at: new Date(`${row.day}T${row.time ?? MORNING}:00`) }))
    .filter((row) => row.at <= now && row.at >= from && Date.parse(row.createdAt) < row.at.getTime())
    .map((row) => ({ id: row.id, text: row.text, day: row.day, time: row.time, at: row.at.toISOString() }));
}

export function markTaskDone(id: string) {
  const row = db.prepare("SELECT done_at AS doneAt FROM tasks WHERE id = ?").get(id) as { doneAt: string | null } | undefined;
  if (!row) return false;
  if (row.doneAt === null) setTaskDone(id, true);
  return true;
}

const named = db.prepare("SELECT project FROM tasks WHERE project IS NOT NULL GROUP BY project ORDER BY MAX(created_at) DESC");

export function projects(): string[] {
  return (named.all() as Array<{ project: string }>).map((row) => row.project);
}

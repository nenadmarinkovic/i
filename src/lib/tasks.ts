import "server-only";

import { db, reorderRows } from "@/lib/db";
import { localDay } from "@/lib/dates";
import type { Priority } from "@/lib/priority";
import { anchorOf, nextDue, type Repeat } from "@/lib/when";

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

const dated = db.prepare(`
  SELECT id, text, due_day AS day, due_time AS time, done_at IS NOT NULL AS done FROM tasks
  WHERE due_day >= ?
  ORDER BY due_day, due_time IS NULL, due_time, created_at
`);

export function datedTasks(from: string) {
  return (dated.all(from) as Array<{ id: string; text: string; day: string; time: string | null; done: number }>).map((row) => ({
    ...row,
    done: row.done === 1,
  }));
}

const insert = db.prepare(
  "INSERT INTO tasks (id, text, due_day, due_time, repeat, priority, project, anchor_day, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
);

export function addTask(
  id: string,
  text: string,
  day: string | null,
  time: string | null,
  repeat: Repeat | null,
  priority: Priority,
  project: string | null = null,
  anchor: number | null = null,
) {
  insert.run(id, text, day, day ? time : null, day ? repeat : null, priority, project, day && repeat ? anchor : null, new Date().toISOString());
  remember(project);
}

const update = db.prepare(`
  UPDATE tasks SET anchor_day = CASE WHEN due_day IS :day AND repeat IS :repeat THEN anchor_day END,
    due_day = :day, due_time = :time, repeat = :repeat, priority = :priority, project = :project
  WHERE id = :id
`);

export function updateTask(id: string, day: string | null, time: string | null, repeat: Repeat | null, priority: Priority, project: string | null) {
  update.run({ id, day, time: day ? time : null, repeat: day ? repeat : null, priority, project });
  remember(project);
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

const one = db.prepare(
  "SELECT text, due_day AS day, due_time AS time, repeat, priority, project, anchor_day AS anchor, next_id AS nextId FROM tasks WHERE id = ?",
);
const finish = db.prepare("UPDATE tasks SET done_at = ? WHERE id = ?");
const link = db.prepare("UPDATE tasks SET next_id = ? WHERE id = ?");
const dropOpen = db.prepare("DELETE FROM tasks WHERE id = ? AND done_at IS NULL");
const remove = db.prepare("DELETE FROM tasks WHERE id = ?");
const rename = db.prepare("UPDATE tasks SET text = ? WHERE id = ?");
const doneAt = db.prepare("SELECT done_at AS doneAt FROM tasks WHERE id = ?");

type Row = {
  text: string;
  day: string | null;
  time: string | null;
  repeat: Repeat | null;
  priority: Priority;
  project: string | null;
  anchor: number | null;
  nextId: string | null;
};

export function setTaskDone(id: string, done: boolean) {
  db.exec("BEGIN");
  try {
    finish.run(done ? new Date().toISOString() : null, id);
    const row = one.get(id) as Row | undefined;
    if (row?.repeat && row.day && done && !row.nextId) {
      const next = crypto.randomUUID();
      const anchor = row.anchor ?? anchorOf(row.day);
      addTask(next, row.text, nextDue(row.day, row.repeat, localDay(new Date()), anchor), row.time, row.repeat, row.priority, row.project, anchor);
      link.run(next, id);
    }
    if (row?.nextId && !done) {
      dropOpen.run(row.nextId);
      link.run(null, id);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function deleteTask(id: string) {
  remove.run(id);
}

export function reorderTasks(ids: string[]) {
  reorderRows("tasks", ids);
}

const setProject = db.prepare("UPDATE tasks SET project = ? WHERE id = ?");

export function moveTask(id: string, project: string | null, ids: string[]) {
  setProject.run(project, id);
  reorderRows("tasks", ids);
  remember(project);
}

export function deleteTasks(ids: string[]) {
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
  rename.run(text, id);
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
  const row = doneAt.get(id) as { doneAt: string | null } | undefined;
  if (!row) return false;
  if (row.doneAt === null) setTaskDone(id, true);
  return true;
}

const named = db.prepare("SELECT project FROM tasks WHERE project IS NOT NULL GROUP BY project ORDER BY MAX(created_at) DESC");

const readKnown = db.prepare("SELECT value FROM settings WHERE key = 'projects.known'");
const writeKnown = db.prepare(
  "INSERT INTO settings (key, value) VALUES ('projects.known', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
);

function known(): string[] {
  const row = readKnown.get() as { value: string } | undefined;
  try {
    const list: unknown = row ? JSON.parse(row.value) : [];
    return Array.isArray(list) ? list.filter((p): p is string => typeof p === "string") : [];
  } catch {
    return [];
  }
}

function remember(project: string | null) {
  if (!project) return;
  const list = known();
  if (list.some((p) => p.toLowerCase() === project.toLowerCase())) return;
  writeKnown.run(JSON.stringify([...list, project].slice(-200)));
}

export function projects(): string[] {
  const used = (named.all() as Array<{ project: string }>).map((row) => row.project);
  const seen = new Set(used.map((p) => p.toLowerCase()));
  return [...used, ...known().filter((p) => !seen.has(p.toLowerCase()))];
}

import "server-only";

import { db } from "@/lib/db";
import type { Priority } from "@/lib/priority";

export type Todo = { id: string; text: string; day: string | null; priority: Priority; done: boolean };

const list = db.prepare(`
  SELECT id, text, due_day AS day, priority, done_at AS doneAt FROM todos
  WHERE done_at IS NULL OR done_at >= ?
  ORDER BY done_at IS NOT NULL, priority DESC, due_day IS NULL, due_day, created_at
`);

export function todos(doneSince: Date): Todo[] {
  return (
    list.all(doneSince.toISOString()) as Array<{ id: string; text: string; day: string | null; priority: Priority; doneAt: string | null }>
  ).map(({ doneAt, ...rest }) => ({ ...rest, done: doneAt !== null }));
}

export function addTodo(id: string, text: string, day: string | null = null, priority: Priority = 0) {
  db.prepare("INSERT INTO todos (id, text, due_day, priority, created_at) VALUES (?, ?, ?, ?, ?)").run(
    id,
    text,
    day,
    priority,
    new Date().toISOString(),
  );
}

export function updateTodo(id: string, day: string | null, priority: Priority) {
  db.prepare("UPDATE todos SET due_day = ?, priority = ? WHERE id = ?").run(day, priority, id);
}

export function setTodoDone(id: string, done: boolean) {
  db.prepare("UPDATE todos SET done_at = ? WHERE id = ?").run(done ? new Date().toISOString() : null, id);
}

export function deleteTodo(id: string) {
  db.prepare("DELETE FROM todos WHERE id = ?").run(id);
}

export function renameTodo(id: string, text: string) {
  db.prepare("UPDATE todos SET text = ? WHERE id = ?").run(text, id);
}

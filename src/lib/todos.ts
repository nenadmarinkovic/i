import "server-only";

import { db } from "@/lib/db";

export type Todo = { id: string; text: string; done: boolean };

const list = db.prepare(`
  SELECT id, text, done_at AS doneAt FROM todos
  WHERE done_at IS NULL OR done_at >= ?
  ORDER BY done_at IS NOT NULL, created_at
`);

export function todos(doneSince: Date): Todo[] {
  return (list.all(doneSince.toISOString()) as Array<{ id: string; text: string; doneAt: string | null }>).map(
    ({ id, text, doneAt }) => ({ id, text, done: doneAt !== null }),
  );
}

export function addTodo(id: string, text: string) {
  db.prepare("INSERT INTO todos (id, text, created_at) VALUES (?, ?, ?)").run(id, text, new Date().toISOString());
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

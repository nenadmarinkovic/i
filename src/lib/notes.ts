import "server-only";

import { db } from "@/lib/db";

export type Note = { id: string; body: string; color: string | null; updatedAt: string };

const list = db.prepare("SELECT id, body, color, updated_at AS updatedAt FROM notes ORDER BY updated_at DESC");

export function notes(): Note[] {
  return (list.all() as Note[]).map(({ id, body, color, updatedAt }) => ({ id, body, color, updatedAt }));
}

export function saveNote(id: string, body: string, color: string | null = null) {
  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO notes (id, body, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET body = excluded.body, color = COALESCE(excluded.color, notes.color), updated_at = excluded.updated_at",
  ).run(id, body, color, now, now);
}

export function setNoteColor(id: string, color: string) {
  db.prepare("UPDATE notes SET color = ? WHERE id = ?").run(color, id);
}

export function deleteNote(id: string) {
  db.prepare("DELETE FROM notes WHERE id = ?").run(id);
}

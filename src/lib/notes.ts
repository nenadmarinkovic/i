import "server-only";

import { db, reorderRows } from "@/lib/db";

export type Note = {
  id: string;
  body: string;
  color: string | null;
  updatedAt: string;
};

const list = db.prepare(
  "SELECT id, body, color, updated_at AS updatedAt FROM notes ORDER BY position IS NULL, position, updated_at DESC",
);

export function notes(): Note[] {
  return (list.all() as Note[]).map(({ id, body, color, updatedAt }) => ({
    id,
    body,
    color,
    updatedAt,
  }));
}

const upsert = db.prepare(
  "INSERT INTO notes (id, body, color, created_at, updated_at, position) VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MIN(position), 0) - 1 FROM notes)) ON CONFLICT(id) DO UPDATE SET body = excluded.body, color = COALESCE(excluded.color, notes.color), updated_at = excluded.updated_at",
);
const paint = db.prepare("UPDATE notes SET color = ? WHERE id = ?");
const remove = db.prepare("DELETE FROM notes WHERE id = ?");

export function saveNote(
  id: string,
  body: string,
  color: string | null = null,
) {
  const now = new Date().toISOString();
  upsert.run(id, body, color, now, now);
}

export function setNoteColor(id: string, color: string) {
  paint.run(color, id);
}

export function reorderNotes(ids: string[]) {
  reorderRows("notes", ids);
}

export function deleteNote(id: string) {
  remove.run(id);
}

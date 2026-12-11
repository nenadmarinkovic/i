import "server-only";

import { db } from "@/lib/db";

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

export function saveNote(
  id: string,
  body: string,
  color: string | null = null,
) {
  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO notes (id, body, color, created_at, updated_at, position) VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MIN(position), 0) - 1 FROM notes)) ON CONFLICT(id) DO UPDATE SET body = excluded.body, color = COALESCE(excluded.color, notes.color), updated_at = excluded.updated_at",
  ).run(id, body, color, now, now);
}

export function setNoteColor(id: string, color: string) {
  db.prepare("UPDATE notes SET color = ? WHERE id = ?").run(color, id);
}

export function reorderNotes(ids: string[]) {
  const read = db.prepare("SELECT position FROM notes WHERE id = ?");
  const place = db.prepare("UPDATE notes SET position = ? WHERE id = ?");
  db.exec("BEGIN");
  try {
    const slots = ids
      .map(
        (id) =>
          (read.get(id) as { position: number | null } | undefined)?.position ??
          null,
      )
      .filter((position): position is number => position !== null)
      .sort((a, b) => a - b);
    const reuse =
      slots.length === ids.length && new Set(slots).size === slots.length;
    ids.forEach((id, index) => place.run(reuse ? slots[index] : index, id));
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function deleteNote(id: string) {
  db.prepare("DELETE FROM notes WHERE id = ?").run(id);
}

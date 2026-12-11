import { readJson } from "@/lib/api-auth";
import { fail, noteJson, reject } from "@/lib/cli-api";
import { isNoteColor } from "@/lib/note-colors";
import * as notes from "@/lib/notes";

export async function GET(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  return Response.json({ notes: notes.notes().map(noteJson) });
}

export async function POST(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  const json = await readJson(request);
  if (json instanceof Response) return json;
  const { text, color } = (json.body ?? {}) as { text?: unknown; color?: unknown };
  if (typeof text !== "string" || !text.trim()) return fail("text is required");
  if (color !== undefined && !isNoteColor(color)) return fail("unknown color");

  const id = crypto.randomUUID();
  notes.saveNote(id, text.slice(0, 20_000), isNoteColor(color) ? color : null);
  const note = notes.notes().find((n) => n.id === id)!;
  return Response.json({ note: noteJson(note) }, { status: 201 });
}

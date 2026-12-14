import { readJson } from "@/lib/api-auth";
import { UUID } from "@/lib/checks";
import { fail, noteJson, reject } from "@/lib/cli-api";
import * as notes from "@/lib/notes";

type Context = { params: Promise<{ id: string }> };

async function found(request: Request, context: Context) {
  const rejected = reject(request);
  if (rejected) return rejected;
  const { id } = await context.params;
  if (!UUID.test(id)) return fail("invalid id");
  return notes.notes().find((note) => note.id === id) ?? fail("note not found", 404);
}

export async function PATCH(request: Request, context: Context) {
  const note = await found(request, context);
  if (note instanceof Response) return note;
  const json = await readJson(request);
  if (json instanceof Response) return json;
  const { text } = (json.body ?? {}) as { text?: unknown };
  if (typeof text !== "string" || !text.trim()) return fail("text must be a non-empty string");
  notes.saveNote(note.id, text.slice(0, 20_000));
  return Response.json({ note: noteJson(notes.notes().find((n) => n.id === note.id)!) });
}

export async function DELETE(request: Request, context: Context) {
  const note = await found(request, context);
  if (note instanceof Response) return note;
  notes.deleteNote(note.id);
  return Response.json({ deleted: note.id });
}

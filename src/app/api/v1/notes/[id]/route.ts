import { UUID } from "@/lib/checks";
import { fail, reject } from "@/lib/cli-api";
import * as notes from "@/lib/notes";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const rejected = reject(request);
  if (rejected) return rejected;
  const { id } = await context.params;
  if (!UUID.test(id)) return fail("invalid id");
  if (!notes.notes().some((note) => note.id === id)) return fail("note not found", 404);
  notes.deleteNote(id);
  return Response.json({ deleted: id });
}

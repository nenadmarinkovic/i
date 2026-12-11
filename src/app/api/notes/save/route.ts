import { getAuthedFromCookie } from "@/lib/auth-server";
import { UUID } from "@/lib/checks";
import { isNoteColor } from "@/lib/note-colors";
import { saveNote } from "@/lib/notes";

export async function POST(request: Request) {
  if (!(await getAuthedFromCookie())) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    id?: unknown;
    body?: unknown;
    color?: unknown;
  } | null;
  if (!body || typeof body.id !== "string" || !UUID.test(body.id)) {
    return Response.json({ error: "invalid id" }, { status: 400 });
  }
  if (typeof body.body !== "string") {
    return Response.json({ error: "invalid body" }, { status: 400 });
  }

  saveNote(
    body.id,
    body.body.slice(0, 20_000),
    isNoteColor(body.color) ? body.color : null,
  );
  return Response.json({ ok: true });
}

import { readJson, rejectUnauthorized } from "@/lib/api-auth";
import { markReminderDone } from "@/lib/reminders";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const rejected = rejectUnauthorized(request);
  if (rejected) return rejected;

  const json = await readJson(request);
  if (json instanceof Response) return json;

  const id = (json.body as { id?: unknown } | null)?.id;
  if (typeof id !== "string" || !UUID.test(id)) return Response.json({ error: "invalid id" }, { status: 400 });

  return markReminderDone(id) ? Response.json({ ok: true }) : Response.json({ error: "not found" }, { status: 404 });
}

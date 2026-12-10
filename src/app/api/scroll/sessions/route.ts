import { readJson, rejectUnauthorized } from "@/lib/api-auth";
import { parseScroll, saveScroll } from "@/lib/scroll";

export async function POST(request: Request) {
  const rejected = rejectUnauthorized(request);
  if (rejected) return rejected;

  const json = await readJson(request);
  if (json instanceof Response) return json;

  const session = parseScroll(json.body);
  if (typeof session === "string") {
    return Response.json({ error: session }, { status: 400 });
  }

  saveScroll(session);
  return Response.json({ ok: true, id: session.id });
}

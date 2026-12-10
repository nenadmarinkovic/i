import { createHash, timingSafeEqual } from "node:crypto";

import { parseSession, saveSession } from "@/lib/focus";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

function authorized(request: Request) {
  const token = process.env.FOCUS_TOKEN;
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer (.+)$/.exec(header);
  if (!token || !match) return false;
  return timingSafeEqual(digest(match[1]), digest(token));
}

// Called by the Focus Mac app. Idempotent by session id.
export async function POST(request: Request) {
  if (!process.env.FOCUS_TOKEN) {
    return Response.json({ error: "FOCUS_TOKEN is not set on the server" }, { status: 503 });
  }
  if (!authorized(request)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }

  const session = parseSession(body);
  if (typeof session === "string") {
    return Response.json({ error: session }, { status: 400 });
  }

  saveSession(session);
  return Response.json({ ok: true, id: session.id });
}

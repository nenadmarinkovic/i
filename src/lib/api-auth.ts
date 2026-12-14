import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export function rejectUnauthorized(request: Request, name: "FOCUS_TOKEN" | "CLI_TOKEN" | "BOOKMARKS_TOKEN" = "FOCUS_TOKEN"): Response | null {
  const token = process.env[name];
  if (!token) {
    return Response.json(
      { error: `${name} is not set on the server` },
      { status: 503 },
    );
  }
  const match = /^Bearer (.+)$/.exec(
    request.headers.get("authorization") ?? "",
  );
  if (!match || !timingSafeEqual(digest(match[1]), digest(token))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}

export async function readJson(
  request: Request,
): Promise<{ body: unknown } | Response> {
  try {
    return { body: await request.json() };
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }
}

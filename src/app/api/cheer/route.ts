import { z } from "zod";

import { getAuthedFromCookie } from "@/lib/auth-server";
import { cheer } from "@/lib/cheer";
import { cheerRequests } from "@/lib/rate-limit";

const RequestSchema = z.object({ id: z.string().min(1).max(100) });

export async function POST(request: Request) {
  if (!(await getAuthedFromCookie())) return new Response("Unauthorized", { status: 401 });

  if (!cheerRequests.check("cheer").allowed) return Response.json({ text: null });
  cheerRequests.hit("cheer");

  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });

  return Response.json({ text: await cheer(parsed.data.id) });
}

import { readJson } from "@/lib/api-auth";
import { FOCUS_LENGTHS } from "@/lib/checks";
import { fail, focusStatus, reject } from "@/lib/cli-api";
import { queueCommand } from "@/lib/commands";

export async function GET(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  return Response.json(focusStatus(new Date()));
}

export async function POST(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  const json = await readJson(request);
  if (json instanceof Response) return json;
  const minutes = (json.body as { minutes?: unknown } | null)?.minutes;
  if (!(FOCUS_LENGTHS as readonly unknown[]).includes(minutes)) return fail(`minutes must be one of ${FOCUS_LENGTHS.join(", ")}`);
  queueCommand("start", minutes as number);
  return Response.json(focusStatus(new Date()), { status: 202 });
}

export async function DELETE(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  queueCommand("stop");
  return Response.json(focusStatus(new Date()), { status: 202 });
}

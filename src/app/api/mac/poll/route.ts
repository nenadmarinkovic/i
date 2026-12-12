import { rejectUnauthorized } from "@/lib/api-auth";
import { markMacSeen, nextCommand, pendingCommand, takeCommands } from "@/lib/commands";
import { dueTasks } from "@/lib/tasks";

const WAIT_MS = 25_000;

export async function GET(request: Request) {
  const rejected = rejectUnauthorized(request);
  if (rejected) return rejected;

  markMacSeen(new Date());
  if (new URL(request.url).searchParams.has("wait") && !pendingCommand(new Date())) {
    await nextCommand(WAIT_MS, request.signal);
  }

  const now = new Date();
  markMacSeen(now);
  return Response.json({ commands: takeCommands(now), reminders: dueTasks(now) });
}

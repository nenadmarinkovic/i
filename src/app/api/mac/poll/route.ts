import { rejectUnauthorized } from "@/lib/api-auth";
import { markMacSeen, takeCommands } from "@/lib/commands";
import { dueTasks } from "@/lib/tasks";

export async function GET(request: Request) {
  const rejected = rejectUnauthorized(request);
  if (rejected) return rejected;

  const now = new Date();
  markMacSeen(now);
  return Response.json({ commands: takeCommands(now), reminders: dueTasks(now) });
}

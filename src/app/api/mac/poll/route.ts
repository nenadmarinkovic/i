import { rejectUnauthorized } from "@/lib/api-auth";
import { markMacSeen, takeCommands } from "@/lib/commands";
import { dueReminders } from "@/lib/reminders";

export async function GET(request: Request) {
  const rejected = rejectUnauthorized(request);
  if (rejected) return rejected;

  const now = new Date();
  markMacSeen(now);
  return Response.json({ commands: takeCommands(now), reminders: dueReminders(now) });
}

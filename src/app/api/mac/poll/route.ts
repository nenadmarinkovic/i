import { rejectUnauthorized } from "@/lib/api-auth";
import { takeCommands } from "@/lib/commands";
import { dueReminders } from "@/lib/reminders";

export async function GET(request: Request) {
  const rejected = rejectUnauthorized(request);
  if (rejected) return rejected;

  const now = new Date();
  return Response.json({ commands: takeCommands(now), reminders: dueReminders(now) });
}

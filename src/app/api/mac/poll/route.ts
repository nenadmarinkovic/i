import { rejectUnauthorized } from "@/lib/api-auth";
import { markMacSeen, nextCommand, pendingCommand, takeCommands } from "@/lib/commands";
import { inboxWithin } from "@/lib/mail";
import { dueTasks } from "@/lib/tasks";

const WAIT_MS = 25_000;
const MAIL_FRESH_MS = 6 * 60 * 60 * 1000;

export async function GET(request: Request) {
  const rejected = rejectUnauthorized(request);
  if (rejected) return rejected;

  markMacSeen(new Date());
  if (new URL(request.url).searchParams.has("wait") && !pendingCommand(new Date())) {
    await nextCommand(WAIT_MS, request.signal);
  }

  const box = await inboxWithin(3000);
  const now = new Date();
  markMacSeen(now);
  const since = now.getTime() - MAIL_FRESH_MS;
  const mail = box && {
    url: box.url,
    messages: box.latest
      .filter((m) => m.received && Date.parse(m.received) >= since)
      .map(({ uid, from, subject }) => ({ uid, from, subject })),
  };
  return Response.json({ commands: takeCommands(now), reminders: dueTasks(now), mail });
}

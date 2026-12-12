import { rejectUnauthorized } from "@/lib/api-auth";
import { markMacSeen, nextCommand, pendingCommand, takeCommands } from "@/lib/commands";
import { recentUnread } from "@/lib/mail";
import { dueTasks } from "@/lib/tasks";

const WAIT_MS = 25_000;

function within<T>(promise: Promise<T>, ms: number, fallback: T) {
  return Promise.race([promise.catch(() => fallback), new Promise<T>((done) => setTimeout(() => done(fallback), ms))]);
}

function mailPage(request: Request) {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
  const proto = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  return `${proto}://${host}/mail`;
}

export async function GET(request: Request) {
  const rejected = rejectUnauthorized(request);
  if (rejected) return rejected;

  markMacSeen(new Date());
  if (new URL(request.url).searchParams.has("wait") && !pendingCommand(new Date())) {
    await nextCommand(WAIT_MS, request.signal);
  }

  const messages = await within(recentUnread(), 3000, []);
  const now = new Date();
  markMacSeen(now);
  return Response.json({ commands: takeCommands(now), reminders: dueTasks(now), mail: { url: mailPage(request), messages } });
}

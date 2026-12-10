import { getAuthedFromCookie } from "@/lib/auth-server";
import { dueReminders } from "@/lib/reminders";

export async function GET() {
  if (!(await getAuthedFromCookie())) return new Response("Unauthorized", { status: 401 });
  return Response.json({ reminders: dueReminders(new Date()) });
}

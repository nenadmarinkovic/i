import { getAuthedFromCookie } from "@/lib/auth-server";
import { dueTasks } from "@/lib/tasks";

export async function GET() {
  if (!(await getAuthedFromCookie())) return new Response("Unauthorized", { status: 401 });
  return Response.json({ reminders: dueTasks(new Date()) });
}

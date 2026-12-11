import { readJson } from "@/lib/api-auth";
import { fail, parseTask, reject, taskJson, taskList } from "@/lib/cli-api";
import * as tasks from "@/lib/tasks";

export async function GET(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  return Response.json({ tasks: taskList(new Date()) });
}

export async function POST(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  const json = await readJson(request);
  if (json instanceof Response) return json;
  const input = (json.body as { text?: unknown } | null)?.text;
  if (typeof input !== "string" || !input.trim()) return fail("text is required");

  const now = new Date();
  const parsed = parseTask(input, now);
  if (!parsed.text) return fail("text is empty after reading the date, priority and project");
  const id = crypto.randomUUID();
  tasks.addTask(id, parsed.text, parsed.day, parsed.time, parsed.repeat, parsed.priority, parsed.project);
  return Response.json({ task: taskJson(tasks.task(id)!, now) }, { status: 201 });
}

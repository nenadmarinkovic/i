import { readJson } from "@/lib/api-auth";
import { UUID } from "@/lib/checks";
import { fail, reject, taskJson } from "@/lib/cli-api";
import * as tasks from "@/lib/tasks";

type Context = { params: Promise<{ id: string }> };

async function found(request: Request, context: Context) {
  const rejected = reject(request);
  if (rejected) return rejected;
  const { id } = await context.params;
  if (!UUID.test(id)) return fail("invalid id");
  return tasks.task(id) ?? fail("task not found", 404);
}

export async function PATCH(request: Request, context: Context) {
  const task = await found(request, context);
  if (task instanceof Response) return task;
  const json = await readJson(request);
  if (json instanceof Response) return json;
  const { done, text } = (json.body ?? {}) as { done?: unknown; text?: unknown };

  if (text !== undefined) {
    const value = typeof text === "string" ? text.trim().slice(0, 300) : "";
    if (!value) return fail("text must be a non-empty string");
    tasks.renameTask(task.id, value);
  }
  if (done !== undefined) {
    if (typeof done !== "boolean") return fail("done must be a boolean");
    tasks.setTaskDone(task.id, done);
  }
  return Response.json({ task: taskJson(tasks.task(task.id)!, new Date()) });
}

export async function DELETE(request: Request, context: Context) {
  const task = await found(request, context);
  if (task instanceof Response) return task;
  tasks.deleteTask(task.id);
  return Response.json({ deleted: task.id });
}

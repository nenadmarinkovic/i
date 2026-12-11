import { focusStatus, reject, taskList } from "@/lib/cli-api";
import { localDay } from "@/lib/dates";
import { weather } from "@/lib/weather";

export async function GET(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  const now = new Date();
  const tasks = taskList(now).filter((task) => task.group === "overdue" || task.group === "today");
  return Response.json({ date: localDay(now), tasks, focus: focusStatus(now), weather: await weather() });
}

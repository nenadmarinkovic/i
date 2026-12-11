import { brief, partOfDay } from "@/lib/brief";
import { focusStatus, reject, taskList } from "@/lib/cli-api";
import { localDay } from "@/lib/dates";
import { day, plainSummary } from "@/lib/day";
import { weather } from "@/lib/weather";

const SUMMARY_WAIT_MS = 8000;

async function summary(now: Date) {
  const written = await Promise.race([
    brief(localDay(now), partOfDay(now)),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), SUMMARY_WAIT_MS)),
  ]);
  return written ?? plainSummary(day(now));
}

export async function GET(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  const now = new Date();
  const tasks = taskList(now).filter((task) => task.group === "overdue" || task.group === "today");
  const [forecast, text] = await Promise.all([weather(), summary(now)]);
  return Response.json({ date: localDay(now), summary: text, tasks, focus: focusStatus(now), weather: forecast });
}

import { connection } from "next/server";

import { NavMenu } from "@/components/nav-menu";
import { formatMinutes, localDay, startOfDay } from "@/lib/dates";
import { sessionsSince } from "@/lib/focus";
import type { NavBadge, NavHref } from "@/lib/nav";
import { reminders } from "@/lib/reminders";
import { todos } from "@/lib/todos";
import { minutesWithin } from "@/lib/week";
import { clockNow, isOverdue } from "@/lib/when";

export async function Overview() {
  await connection();

  const now = new Date();
  const nowMs = now.getTime();
  const dayStart = startOfDay(now);
  const today = localDay(now);
  const time = clockNow(now);

  const focusSessions = sessionsSince(dayStart);
  const focusMinutes = minutesWithin(
    focusSessions,
    dayStart.getTime(),
    nowMs + 1,
    nowMs,
  );
  const focusing = focusSessions.some(
    (s) => s.running && Date.parse(s.end) > nowMs,
  );
  const open = todos(dayStart).filter((t) => !t.done).length;
  const due = reminders(dayStart).filter((r) => !r.done && r.day <= today);
  const overdue = due.filter((r) => isOverdue(r, today, time)).length;

  const badges: Partial<Record<NavHref, NavBadge>> = {};
  if (focusing || focusMinutes > 0)
    badges["/focus"] = { value: formatMinutes(focusMinutes), live: focusing };
  if (open > 0) badges["/todo"] = { value: String(open) };
  if (due.length > 0)
    badges["/reminders"] = {
      value: String(due.length),
      tone: overdue > 0 ? "signal" : undefined,
    };

  return <NavMenu badges={badges} />;
}

import { connection } from "next/server";

import { NavMenu } from "@/components/nav-menu";
import { formatMinutes, localDay, startOfDay } from "@/lib/dates";
import { sessionsSince } from "@/lib/focus";
import type { NavBadge, NavHref } from "@/lib/nav";
import { tasks } from "@/lib/tasks";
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
  const open = tasks(dayStart).filter((t) => !t.done);
  const overdue = open.filter((t) => isOverdue(t, today, time)).length;

  const badges: Partial<Record<NavHref, NavBadge>> = {};
  if (focusing || focusMinutes > 0)
    badges["/focus"] = { value: formatMinutes(focusMinutes), live: focusing };
  if (open.length > 0)
    badges["/tasks"] = {
      value: String(open.length),
      tone: overdue > 0 ? "signal" : undefined,
    };

  return <NavMenu badges={badges} />;
}

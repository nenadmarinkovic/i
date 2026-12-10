import { connection } from "next/server";

import { NavMenu } from "@/components/nav-menu";
import { formatMinutes, startOfDay } from "@/lib/dates";
import { sessionsSince } from "@/lib/focus";
import type { NavBadge, NavHref } from "@/lib/nav";
import { peopleToday } from "@/lib/people";
import { todos } from "@/lib/todos";
import { minutesWithin } from "@/lib/week";

export async function Overview() {
  await connection();

  const now = new Date();
  const nowMs = now.getTime();
  const dayStart = startOfDay(now);

  const focusSessions = sessionsSince(dayStart);
  const focusMinutes = minutesWithin(focusSessions, dayStart.getTime(), nowMs + 1, nowMs);
  const focusing = focusSessions.some((s) => s.running && Date.parse(s.end) > nowMs);
  const open = todos(dayStart).filter((t) => !t.done).length;
  const people = peopleToday(now);
  const due = people.followUps.length + people.overdue.length;

  const badges: Partial<Record<NavHref, NavBadge>> = {};
  if (focusing || focusMinutes > 0) badges["/focus"] = { value: formatMinutes(focusMinutes), live: focusing };
  if (open > 0) badges["/todo"] = { value: String(open) };
  if (due > 0) badges["/people"] = { value: String(due) };

  return <NavMenu badges={badges} />;
}

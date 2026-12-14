import { connection } from "next/server";

import { NavMenu } from "@/components/nav-menu";
import { formatMinutes, localDay, startOfDay } from "@/lib/dates";
import { sessionsSince } from "@/lib/focus";
import type { NavBadge, NavHref } from "@/lib/nav";
import { inboxWithin } from "@/lib/mail";
import { opsAlertsWithin, type OpsAlert } from "@/lib/ops-alerts";
import { tasks } from "@/lib/tasks";
import { minutesWithin } from "@/lib/week";
import { clockNow, isOverdue } from "@/lib/when";

function alertBadge(alerts: OpsAlert[]): NavBadge | undefined {
  const count = alerts.reduce((sum, a) => sum + a.count, 0);
  if (count === 0) return undefined;
  return { value: String(count), tone: alerts.some((a) => a.tone === "bad") ? "alert" : undefined };
}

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
      tone: overdue > 0 ? "alert" : undefined,
    };

  const [ops, box] = await Promise.all([opsAlertsWithin(1500), inboxWithin(1500)]);
  if (box && box.unread > 0) badges["/mail"] = { value: String(box.unread), live: true };
  if (ops) {
    const sites = alertBadge(ops.sites);
    const server = alertBadge(ops.server);
    if (sites) badges["/sites"] = sites;
    if (server) badges["/server"] = server;
    const usage = alertBadge(ops.usage);
    if (usage) badges["/usage"] = usage;
  }

  return <NavMenu badges={badges} />;
}

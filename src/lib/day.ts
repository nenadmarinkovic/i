import "server-only";

import { addDays, formatMinutes, localDay, startOfDay } from "@/lib/dates";
import { sessionsSince } from "@/lib/focus";
import { goals } from "@/lib/goals";
import { SITES, scrollSince, type Site } from "@/lib/scroll";
import { tasks } from "@/lib/tasks";
import { minutesWithin } from "@/lib/week";
import { clockNow, dayLabel, isOverdue } from "@/lib/when";

export const SOON_DAYS = 3;

export type Soon = {
  id: string;
  text: string;
  when: string;
  kind: "task";
  overdue: boolean;
};

export type Day = {
  overdue: number;
  dueToday: number;
  soon: Soon[];
  focus: { today: number; yesterday: number; goal: number | null };
  scroll: {
    today: number;
    yesterday: number;
    budget: number | null;
    top: string | null;
  };
};

export function day(now: Date): Day {
  const nowMs = now.getTime();
  const today = localDay(now);
  const time = clockNow(now);
  const start = startOfDay(now);
  const yesterday = addDays(start, -1);
  const until = localDay(addDays(start, SOON_DAYS));

  const open = tasks(start).filter((t) => !t.done);
  const overdue = open.filter((t) => isOverdue(t, today, time));
  const dated = open.filter(
    (t) => t.day !== null && t.day <= until && !isOverdue(t, today, time),
  );

  const label = (d: string, t: string | null) =>
    `${dayLabel(d, today)}${t ? ` ${t}` : ""}`;
  const soon: Soon[] = [
    ...overdue.map((t) => ({
      id: t.id,
      text: t.text,
      when: label(t.day!, t.time),
      kind: "task" as const,
      overdue: true,
      key: `0${t.day}${t.time ?? ""}`,
    })),
    ...dated.map((t) => ({
      id: t.id,
      text: t.text,
      when: label(t.day!, t.time),
      kind: "task" as const,
      overdue: false,
      key: `1${t.day}${t.time ?? "99"}`,
    })),
  ]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(({ key, ...rest }) => (void key, rest));

  const focus = sessionsSince(yesterday);
  const scroll = scrollSince(yesterday);
  const within = (
    items: Array<{ start: string; end: string }>,
    from: Date,
    to: number,
  ) => minutesWithin(items, from.getTime(), to, nowMs);
  const top = (Object.keys(SITES) as Site[])
    .map((site) => ({
      name: SITES[site],
      minutes: within(
        scroll.filter((s) => s.site === site),
        start,
        nowMs + 1,
      ),
    }))
    .sort((a, b) => b.minutes - a.minutes)[0];
  const target = goals();

  return {
    overdue: overdue.length,
    dueToday: dated.filter((t) => t.day === today).length,
    soon,
    focus: {
      today: within(focus, start, nowMs + 1),
      yesterday: within(focus, yesterday, start.getTime()),
      goal: target.focus,
    },
    scroll: {
      today: within(scroll, start, nowMs + 1),
      yesterday: within(scroll, yesterday, start.getTime()),
      budget: target.scroll,
      top: top && top.minutes >= 1 ? top.name : null,
    },
  };
}

export function plainSummary(d: Day) {
  const ahead = d.soon.filter((s) => !s.overdue).length;
  const due = [
    d.overdue > 0 && `${d.overdue} overdue`,
    d.dueToday > 0 && `${d.dueToday} due today`,
  ].filter(Boolean);
  const first = due.length
    ? `You have ${due.join(" and ")}${ahead - d.dueToday > 0 ? `, and ${ahead - d.dueToday} more in the next ${SOON_DAYS} days` : ""}.`
    : ahead > 0
      ? `Nothing due today; ${ahead} ${ahead === 1 ? "thing" : "things"} coming up in the next ${SOON_DAYS} days.`
      : `Nothing due in the next ${SOON_DAYS} days.`;
  const focus =
    d.focus.today >= 1
      ? `${formatMinutes(d.focus.today)} of focus so far`
      : "No focus yet today";
  const over =
    d.scroll.budget !== null && d.scroll.today > d.scroll.budget
      ? `, ${formatMinutes(d.scroll.today - d.scroll.budget)} over budget`
      : "";
  const scroll =
    d.scroll.today >= 1
      ? `${formatMinutes(d.scroll.today)} scrolling${d.scroll.top ? `, mostly ${d.scroll.top}` : ""}${over}`
      : "no scrolling";
  return `${first} ${focus}, ${scroll}.`;
}

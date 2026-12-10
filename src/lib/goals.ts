import "server-only";

import { addDays, startOfDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { sessionsSince } from "@/lib/focus";
import { FOCUS_GOALS, SCROLL_BUDGETS } from "@/lib/goal-options";
import { minutesWithin } from "@/lib/week";

export type Goals = { focus: number | null; scroll: number | null };

const read = db.prepare("SELECT value FROM settings WHERE key = ?");
const write = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value");
const remove = db.prepare("DELETE FROM settings WHERE key = ?");

function number(key: string, allowed: number[]) {
  const row = read.get(key) as { value: string } | undefined;
  const value = Number(row?.value);
  return allowed.includes(value) ? value : null;
}

export function goals(): Goals {
  return { focus: number("focus_goal", FOCUS_GOALS), scroll: number("scroll_budget", SCROLL_BUDGETS) };
}

export function setGoal(key: "focus_goal" | "scroll_budget", value: number | null) {
  if (value === null) remove.run(key);
  else write.run(key, String(value));
}

export function focusStreak(goal: number, now: Date) {
  const today = startOfDay(now);
  const sessions = sessionsSince(addDays(today, -365));
  const met = (day: Date) =>
    minutesWithin(sessions, day.getTime(), addDays(day, 1).getTime(), now.getTime()) >= goal;
  let streak = met(today) ? 1 : 0;
  for (let day = addDays(today, -1); streak < 366 && met(day); day = addDays(day, -1)) streak += 1;
  return streak;
}

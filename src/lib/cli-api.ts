import "server-only";

import { rejectUnauthorized } from "@/lib/api-auth";
import { FOCUS_LENGTHS } from "@/lib/checks";
import { macSeen, pendingCommand } from "@/lib/commands";
import { addDays, localDay, startOfDay } from "@/lib/dates";
import { sessionsSince } from "@/lib/focus";
import { focusStreak, goals } from "@/lib/goals";
import type { Note } from "@/lib/notes";
import { parsePriority, type Priority } from "@/lib/priority";
import { cleanProject, parseProject } from "@/lib/project";
import * as tasks from "@/lib/tasks";
import { minutesWithin } from "@/lib/week";
import { clockNow, isOverdue, parseWhen, whenLabel } from "@/lib/when";

export const reject = (request: Request) => rejectUnauthorized(request, "CLI_TOKEN");

export const fail = (error: string, status = 400) => Response.json({ error }, { status });

export type Group = "overdue" | "today" | "tomorrow" | "later" | "anytime" | "done";

function group(task: tasks.Task, now: Date): Group {
  const today = localDay(now);
  if (task.done) return "done";
  if (!task.day) return "anytime";
  if (isOverdue(task, today, clockNow(now))) return "overdue";
  if (task.day === today) return "today";
  if (task.day === localDay(addDays(now, 1))) return "tomorrow";
  return "later";
}

export function taskJson(task: tasks.Task, now: Date) {
  return {
    id: task.id,
    text: task.text,
    day: task.day,
    time: task.time,
    repeat: task.repeat,
    priority: task.priority,
    project: task.project,
    done: task.done,
    group: group(task, now),
    when: task.day ? whenLabel(task.day, task.time, localDay(now)) : null,
  };
}

export function taskList(now: Date) {
  return tasks.tasks(startOfDay(now)).map((task) => taskJson(task, now));
}

export function parseTask(input: string, now: Date) {
  const tagged = parseProject(input);
  const flagged = parsePriority(tagged.text);
  const when = parseWhen(flagged.text, now);
  const text = (when.text || tagged.text).trim().slice(0, 300);
  const known = tasks.projects().find((p) => p.toLowerCase() === tagged.project?.toLowerCase());
  return {
    text,
    day: when.day,
    time: when.day ? when.time : null,
    repeat: when.day ? when.repeat : null,
    priority: (flagged.priority ?? 0) as Priority,
    project: cleanProject(known ?? tagged.project),
  };
}

export function noteJson(note: Note) {
  const [first = ""] = note.body.split("\n");
  return { id: note.id, title: first.trim() || "Untitled", body: note.body, color: note.color, updatedAt: note.updatedAt };
}

export function focusStatus(now: Date) {
  const from = startOfDay(now);
  const sessions = sessionsSince(from);
  const running = sessions.findLast((s) => s.running && Date.parse(s.end) > now.getTime());
  const goal = goals().focus;
  const seen = macSeen();
  return {
    running: running ? { start: running.start, end: running.end, plannedMinutes: running.plannedMinutes } : null,
    todayMinutes: Math.round(minutesWithin(sessions, from.getTime(), addDays(from, 1).getTime(), now.getTime())),
    sessionsToday: sessions.length,
    goalMinutes: goal,
    streak: goal ? focusStreak(goal, now) : 0,
    pending: pendingCommand(now)?.kind ?? null,
    macSeen: seen?.toISOString() ?? null,
    lengths: FOCUS_LENGTHS,
  };
}

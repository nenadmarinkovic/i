import {
  format,
  formatDistanceStrict,
  isThisYear,
  isToday,
  isYesterday,
} from "date-fns";

import { capitalize, formatMinutes } from "@/lib/dates";
import type { Cell } from "@/lib/inspect";
import { noteParts } from "@/lib/note-text";

export type Row = Record<string, Cell>;

export type Entry = {
  time: string | null;
  title: string;
  details: (string | null)[];
  tone?: "done" | "live" | "signal";
};

const SITE_NAMES: Record<string, string> = {
  "x.com": "X",
  "reddit.com": "Reddit",
  "n1info.com": "N1",
};

const ISO = /^\d{4}-\d{2}-\d{2}T/;

export function text(value: Cell) {
  return value === null ? "" : String(value);
}

function minutesBetween(start: Cell, end: Cell) {
  return Math.max(
    0,
    (Date.parse(text(end)) - Date.parse(text(start))) / 60_000,
  );
}

export function dayLabel(day: string) {
  const date = new Date(`${day}T12:00:00`);
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  return format(date, isThisYear(date) ? "EEEE d MMM" : "EEEE d MMM yyyy");
}

function dueLabel(day: Cell, time: Cell) {
  if (day === null) return null;
  const date = new Date(`${text(day)}T12:00:00`);
  const label = isToday(date)
    ? "today"
    : format(date, isThisYear(date) ? "EEE d MMM" : "d MMM yyyy");
  return `Due ${label}${time ? ` at ${text(time)}` : ""}`;
}

function since(from: Cell, to: Cell) {
  const seconds = Math.round(
    (Date.parse(text(to)) - Date.parse(text(from))) / 1000,
  );
  if (seconds < 60) return `${Math.max(0, seconds)} s`;
  return formatMinutes(seconds / 60);
}

export function describe(
  table: string,
  row: Row,
  now: number | null = null,
): Entry {
  switch (table) {
    case "focus_sessions": {
      const minutes = minutesBetween(row.start, row.end);
      const running = row.running === 1;
      return {
        time: text(row.start),
        title: `${capitalize(formatMinutes(minutes))} focus`,
        details: [
          running ? "Running" : row.completed ? "Completed" : "Stopped early",
          `planned ${formatMinutes(Number(row.planned_minutes))}`,
        ],
        tone: running ? "live" : row.completed ? undefined : "signal",
      };
    }
    case "scroll_sessions": {
      const running = row.running === 1;
      return {
        time: text(row.start),
        title: SITE_NAMES[text(row.site)] ?? text(row.site),
        details: [
          capitalize(formatMinutes(minutesBetween(row.start, row.end))),
          running ? "Live" : null,
        ],
        tone: running ? "live" : "signal",
      };
    }
    case "tasks": {
      const done = row.done_at !== null && row.done_at !== undefined;
      const priority = Number(row.priority ?? 0);
      return {
        time: text(done ? row.done_at : row.created_at),
        title: text(row.text),
        details: [
          done ? "Done" : "Added",
          dueLabel(row.due_day ?? null, row.due_time ?? null),
          row.project ? text(row.project) : null,
          priority > 0 ? `Priority ${priority}` : null,
          row.repeat ? `Repeats ${text(row.repeat)}` : null,
        ],
        tone: done ? "done" : undefined,
      };
    }
    case "notes": {
      const { title, preview } = noteParts(text(row.body));
      return {
        time: text(row.updated_at),
        title,
        details: [
          row.updated_at !== row.created_at ? "Edited" : "Created",
          preview || null,
        ],
      };
    }
    case "commands": {
      const start = row.kind === "start";
      return {
        time: text(row.created_at),
        title: start
          ? `Start focus${row.minutes ? ` · ${formatMinutes(Number(row.minutes))}` : ""}`
          : "Stop focus",
        details: [
          row.taken_at
            ? `Picked up by the Mac after ${since(row.created_at, row.taken_at)}`
            : "Not picked up",
        ],
        tone: row.taken_at ? undefined : "signal",
      };
    }
    case "sessions":
      return {
        time: text(row.created_at),
        title: "Signed in",
        details: [
          now !== null && row.seen_at
            ? `Last seen ${formatDistanceStrict(new Date(text(row.seen_at)), now, { addSuffix: true })}`
            : null,
        ],
      };
    default: {
      const values = Object.entries(row);
      const time =
        values.find(([, v]) => typeof v === "string" && ISO.test(v))?.[1] ??
        null;
      const title =
        values.find(
          ([key, v]) => key !== "id" && typeof v === "string" && !ISO.test(v),
        )?.[1] ??
        row.id ??
        "Row";
      return {
        time: time === null ? null : text(time),
        title: text(title),
        details: [],
      };
    }
  }
}

export function recordTime(table: string, row: Row) {
  return describe(table, row).time;
}

export function localDay(iso: string) {
  return format(new Date(iso), "yyyy-MM-dd");
}

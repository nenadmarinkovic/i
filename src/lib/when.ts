import { addDays, localDay } from "@/lib/dates";

export type Repeat = "day" | "weekdays" | "week" | "month" | "year";

export const REPEATS: Repeat[] = ["day", "weekdays", "week", "month", "year"];

export type When = { text: string; day: string | null; time: string | null; repeat: Repeat | null };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTH = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const WEEKDAY = "(mon|tue|wed|thu|fri|sat|sun)[a-z]*";

const pad = (n: number) => String(n).padStart(2, "0");
const hm = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

function dateOn(now: Date, month: number, day: number, year?: number) {
  const date = new Date(year ?? now.getFullYear(), month, day);
  if (date.getMonth() !== month) return null;
  if (year === undefined && localDay(date) < localDay(now)) date.setFullYear(date.getFullYear() + 1);
  return localDay(date);
}

function lastDate(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function step(day: string, repeat: Repeat, anchor: number) {
  const date = new Date(`${day}T12:00:00`);
  if (repeat === "day") return addDays(date, 1);
  if (repeat === "week") return addDays(date, 7);
  if (repeat === "weekdays") return addDays(date, date.getDay() === 5 ? 3 : date.getDay() === 6 ? 2 : 1);
  const months = repeat === "month" ? 1 : 12;
  const year = date.getFullYear() + Math.floor((date.getMonth() + months) / 12);
  const month = (date.getMonth() + months) % 12;
  return new Date(year, month, Math.min(anchor, lastDate(year, month)), 12);
}

export function anchorOf(day: string) {
  return Number(day.slice(8, 10));
}

export function nextDue(day: string, repeat: Repeat, today: string, anchor = anchorOf(day)) {
  let next = localDay(step(day, repeat, anchor));
  while (next <= today) next = localDay(step(next, repeat, anchor));
  return next;
}

export function repeatLabel(repeat: Repeat, day: string) {
  if (repeat === "day") return "Daily";
  if (repeat === "weekdays") return "Weekdays";
  const date = new Date(`${day}T12:00:00`);
  if (repeat === "week") return `Every ${date.toLocaleDateString("en-GB", { weekday: "short" })}`;
  if (repeat === "month") return "Monthly";
  return "Yearly";
}

function clock(hours: number, minutes: number, meridiem?: string) {
  let h = hours;
  if (meridiem === "pm" && h < 12) h += 12;
  if (meridiem === "am" && h === 12) h = 0;
  if (h > 23 || minutes > 59) return null;
  return `${pad(h)}:${pad(minutes)}`;
}

export function parseWhen(input: string, now: Date, fallback: string | null = null): When {
  let text = ` ${input} `;
  let day = null as string | null;
  let time = null as string | null;
  let repeat = null as Repeat | null;

  const take = (pattern: string, handle: (m: RegExpExecArray) => boolean) => {
    const regex = new RegExp(`\\s(?:(?:on|at|by|due)\\s+)?${pattern}(?=[\\s,.!?]|$)`, "i");
    const match = regex.exec(text);
    if (!match || !handle(match)) return;
    text = text.slice(0, match.index) + " " + text.slice(match.index + match[0].length);
  };

  take("(?:every\\s+(day|weekday|week|month|year)|(daily|weekly|monthly|yearly|annually))", (m) => {
    const word = (m[1] ?? m[2]).toLowerCase();
    repeat = word.startsWith("day") || word === "daily" ? "day" : word === "weekday" ? "weekdays" : word.startsWith("week") ? "week" : word.startsWith("month") ? "month" : "year";
    if (repeat === "weekdays") {
      const shift = now.getDay() === 6 ? 2 : now.getDay() === 0 ? 1 : 0;
      day = localDay(addDays(now, shift));
    }
    return true;
  });
  if (!repeat)
    take(`every\\s+${WEEKDAY}`, (m) => {
      const target = WEEKDAYS.indexOf(m[1].toLowerCase());
      repeat = "week";
      day = localDay(addDays(now, (target - now.getDay() + 7) % 7));
      return true;
    });
  if (!repeat)
    take("every\\s+(\\d{1,2})(?:st|nd|rd|th)", (m) => {
      const date = Number(m[1]);
      if (date < 1 || date > 31) return false;
      repeat = "month";
      const candidate = new Date(now.getFullYear(), now.getMonth(), Math.min(date, lastDate(now.getFullYear(), now.getMonth())));
      day = localDay(localDay(candidate) >= localDay(now) ? candidate : new Date(now.getFullYear(), now.getMonth() + 1, Math.min(date, lastDate(now.getFullYear(), now.getMonth() + 1))));
      return true;
    });

  take("in\\s+(\\d{1,3})\\s*(m|mins?|minutes?|h|hrs?|hours?|d|days?|w|weeks?)", (m) => {
    const amount = Number(m[1]);
    const unit = m[2].toLowerCase()[0];
    if (unit === "m" || unit === "h") {
      const at = new Date(now.getTime() + amount * (unit === "m" ? 60_000 : 3_600_000));
      day = localDay(at);
      time = hm(at);
    } else {
      day = localDay(addDays(now, amount * (unit === "w" ? 7 : 1)));
    }
    return true;
  });

  if (!day) take("(\\d{4})-(\\d{2})-(\\d{2})", (m) => !!(day = dateOn(now, Number(m[2]) - 1, Number(m[3]), Number(m[1]))));
  if (!day)
    take("(\\d{1,2})\\.(\\d{1,2})\\.?(\\d{4})?", (m) => !!(day = dateOn(now, Number(m[2]) - 1, Number(m[1]), m[3] ? Number(m[3]) : undefined)));
  if (!day) take(`(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH}`, (m) => !!(day = dateOn(now, MONTHS.indexOf(m[2].toLowerCase()), Number(m[1]))));
  if (!day) take(`${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?`, (m) => !!(day = dateOn(now, MONTHS.indexOf(m[1].toLowerCase()), Number(m[2]))));
  if (!day) take("(today)", () => !!(day = localDay(now)));
  if (!day)
    take("(tonight)", () => {
      day = localDay(now);
      time = "20:00";
      return true;
    });
  if (!day) take("(tomorrow|tmrw?)", () => !!(day = localDay(addDays(now, 1))));
  if (!day) take("next\\s+week", () => !!(day = localDay(addDays(now, ((8 - now.getDay()) % 7) || 7))));
  if (!day)
    take(`(?:next\\s+)?${WEEKDAY}`, (m) => {
      const target = WEEKDAYS.indexOf(m[1].toLowerCase());
      day = localDay(addDays(now, ((target - now.getDay() + 7) % 7) || 7));
      return true;
    });

  if (!time) take("(\\d{1,2}):(\\d{2})\\s*(am|pm)?", (m) => !!(time = clock(Number(m[1]), Number(m[2]), m[3]?.toLowerCase())));
  if (!time) take("(\\d{1,2})\\s*(am|pm)", (m) => !!(time = clock(Number(m[1]), 0, m[2].toLowerCase())));
  if (!time) take("(noon)", () => !!(time = "12:00"));
  if (!time) take("(?:at)\\s+(\\d{1,2})", (m) => !!(time = clock(Number(m[1]), 0)));

  if (time && !day) day = fallback ?? (time > hm(now) ? localDay(now) : localDay(addDays(now, 1)));
  if (repeat && !day) day = fallback ?? localDay(now);
  if (repeat && day === localDay(now) && time && time <= hm(now)) day = nextDue(day, repeat, localDay(now));

  return { text: text.replace(/\s+/g, " ").trim().replace(/[\s,]+$/, ""), day, time, repeat };
}

export function dayLabel(day: string, today: string) {
  const date = new Date(`${day}T12:00:00`);
  const diff = Math.round((date.getTime() - new Date(`${today}T12:00:00`).getTime()) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
  });
}

export function whenLabel(day: string, time: string | null, today: string) {
  return time ? `${dayLabel(day, today)} ${time}` : dayLabel(day, today);
}

export function isOverdue(item: { day: string | null; time: string | null; done: boolean }, today: string, now: string) {
  if (item.done || item.day === null) return false;
  return item.day < today || (item.day === today && item.time !== null && item.time <= now);
}

export function clockNow(date: Date) {
  return hm(date);
}

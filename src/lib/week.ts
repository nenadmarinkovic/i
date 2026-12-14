import { addDays, startOfDay, startOfWeek } from "@/lib/dates";

export type Interval = { start: string; end: string };

export type Day = {
  key: string;
  name: string;
  minutes: number;
  isToday: boolean;
  isFuture: boolean;
};

export function minutesWithin(intervals: Interval[], from: number, to: number, now: number) {
  return intervals.reduce((sum, interval) => {
    const start = Math.max(Date.parse(interval.start), from);
    const end = Math.min(Date.parse(interval.end), to, now);
    return sum + Math.max(0, end - start) / 60_000;
  }, 0);
}

export function week(now: Date, intervals: Interval[]): Day[] {
  const today = startOfDay(now).getTime();
  const monday = startOfWeek(now);
  return Array.from({ length: 7 }, (_, i) => {
    const from = addDays(monday, i);
    return {
      key: from.toISOString(),
      name: from.toLocaleDateString("en-GB", { weekday: "long" }),
      minutes: minutesWithin(intervals, from.getTime(), addDays(from, 1).getTime(), now.getTime()),
      isToday: from.getTime() === today,
      isFuture: from.getTime() > today,
    };
  });
}

export function lastDays(now: Date, count: number, intervals: Interval[]): Day[] {
  const today = startOfDay(now);
  return Array.from({ length: count }, (_, i) => {
    const from = addDays(today, i - count + 1);
    return {
      key: from.toISOString(),
      name: from.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }),
      minutes: minutesWithin(intervals, from.getTime(), addDays(from, 1).getTime(), now.getTime()),
      isToday: i === count - 1,
      isFuture: false,
    };
  });
}

export function chartMax(...weeks: Day[][]) {
  const top = Math.max(60, ...weeks.flat().map((d) => d.minutes));
  return Math.ceil(top / 30) * 30;
}

import "server-only";

import { cacheLife } from "next/cache";
import ical, { type VEvent } from "node-ical";

import { addDays, localDay } from "@/lib/dates";

export type CalendarEvent = {
  id: string;
  title: string;
  day: string;
  start: string | null;
  end: string | null;
  location: string | null;
};

const urls = () =>
  (process.env.CALENDAR_URL ?? "")
    .split(/[\s,]+/)
    .map((url) => url.trim().replace(/^webcal:/, "https:"))
    .filter(Boolean);

export const hasCalendar = () => urls().length > 0;

function text(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object" && "val" in value) return String((value as { val: unknown }).val).trim();
  return "";
}

const hm = (date: Date) => date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });

export function eventsFrom(body: string, from: Date, to: Date): CalendarEvent[] {
  const parsed = ical.sync.parseICS(body);
  const found: CalendarEvent[] = [];
  for (const item of Object.values(parsed)) {
    if (!item || item.type !== "VEVENT") continue;
    const event = item as VEvent;
    if (String(event.status ?? "").toUpperCase() === "CANCELLED") continue;
    for (const instance of ical.expandRecurringEvent(event, { from, to, expandOngoing: true })) {
      const start = new Date(instance.start);
      const end = new Date(instance.end ?? instance.start);
      if (end <= from || start >= to) continue;
      const allDay = instance.isFullDay;
      const day = localDay(start < from ? from : start);
      found.push({
        id: `${event.uid}|${start.toISOString()}`,
        title: text(instance.summary) || "Busy",
        day,
        start: allDay ? null : hm(start),
        end: allDay ? null : hm(end),
        location: text(event.location) || null,
      });
    }
  }
  return found.sort((a, b) => a.day.localeCompare(b.day) || (a.start ?? "").localeCompare(b.start ?? ""));
}

export async function calendar(today: string): Promise<CalendarEvent[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 3600 });

  const from = new Date(`${today}T00:00:00`);
  const to = addDays(from, 2);
  const lists = await Promise.all(
    urls().map(async (url) => {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
        if (!response.ok) return [];
        return eventsFrom(await response.text(), from, to);
      } catch (error) {
        console.error("[calendar]", error instanceof Error ? error.message : error);
        return [];
      }
    }),
  );
  return lists.flat().sort((a, b) => a.day.localeCompare(b.day) || (a.start ?? "").localeCompare(b.start ?? ""));
}

export function nextEvent(events: CalendarEvent[], today: string, time: string) {
  return events.find((e) => e.day === today && e.start !== null && (e.end ?? e.start) > time) ?? null;
}

export const tomorrowOf = (today: string) => localDay(addDays(new Date(`${today}T12:00:00`), 1));

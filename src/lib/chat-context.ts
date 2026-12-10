import "server-only";

import { calendar, hasCalendar } from "@/lib/calendar";
import { addDays, formatMinutes, localDay, startOfDay, startOfWeek } from "@/lib/dates";
import { sessionsSince } from "@/lib/focus";
import { focusStreak, goals } from "@/lib/goals";
import { priorityLabel } from "@/lib/priority";
import { reminders } from "@/lib/reminders";
import { SITES, scrollSince, type Site } from "@/lib/scroll";
import { todos } from "@/lib/todos";
import { departures, STOP } from "@/lib/transit";
import { minutesWithin } from "@/lib/week";
import { PLACE, rainNote, weather } from "@/lib/weather";
import { repeatLabel } from "@/lib/when";

const HISTORY_DAYS = 28;

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const dayName = (date: Date) => date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

export async function chatContext(): Promise<string> {
  const now = new Date();
  const nowMs = now.getTime();
  const today = localDay(now);
  const dayStart = startOfDay(now);
  const since = addDays(dayStart, -HISTORY_DAYS + 1);

  const [forecast, trams, events] = await Promise.all([weather(), departures(), hasCalendar() ? calendar(today) : Promise.resolve(null)]);
  const target = goals();

  const allTodos = todos(since);
  const openTodos = allTodos.filter((t) => !t.done);
  const doneTodos = allTodos.filter((t) => t.done);

  const allReminders = reminders(since);
  const openReminders = allReminders.filter((r) => !r.done);
  const doneReminders = allReminders.filter((r) => r.done);

  const focus = sessionsSince(since);
  const scroll = scrollSince(since);

  const days = Array.from({ length: HISTORY_DAYS }, (_, i) => {
    const from = addDays(since, i);
    const to = addDays(from, 1).getTime();
    const focusMin = minutesWithin(focus, from.getTime(), to, nowMs);
    const sites = (Object.keys(SITES) as Site[])
      .map((site) => [site, minutesWithin(scroll.filter((s) => s.site === site), from.getTime(), to, nowMs)] as const)
      .filter(([, m]) => m > 0);
    const scrollText = sites.length ? sites.map(([site, m]) => `${SITES[site]} ${formatMinutes(m)}`).join(", ") : "none";
    return `${localDay(from)} (${dayName(from)}): focus ${focusMin > 0 ? formatMinutes(focusMin) : "none"}; scroll ${scrollText}`;
  });

  const focusToday = focus
    .filter((s) => Date.parse(s.start) >= dayStart.getTime())
    .map((s) => {
      const live = s.running && Date.parse(s.end) > nowMs;
      const state = live ? "running now" : s.completed ? "completed" : "stopped early";
      return `${clock(s.start)}–${live ? "now" : clock(s.end)}, planned ${s.plannedMinutes} min, ${state}`;
    });

  const reminderLine = (r: (typeof allReminders)[number]) =>
    `${r.day}${r.time ? ` ${r.time}` : ""} — ${r.text}${r.priority ? ` [${priorityLabel(r.priority).toLowerCase()} priority]` : ""}${r.repeat ? ` (repeats: ${repeatLabel(r.repeat, r.day).toLowerCase()})` : ""}`;
  const rain = forecast ? rainNote(forecast, now) : null;

  const sections = [
    `Now: ${now.toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })} (today is ${today}, week starts ${localDay(startOfWeek(now))}).`,
    forecast
      ? `Weather in ${PLACE.name}: ${forecast.temperature}° and ${forecast.condition}, high ${forecast.high}°, low ${forecast.low}°, rain chance ${forecast.rainChance}%, sunset ${forecast.sunset}.${rain ? ` Hourly forecast: ${rain.toLowerCase()}.` : ""}`
      : `Weather in ${PLACE.name}: unavailable.`,
    events
      ? `<calendar_today_and_tomorrow>\n${events.map((e) => `${e.day} ${e.start ? `${e.start}–${e.end}` : "all day"} — ${e.title}${e.location ? ` @ ${e.location}` : ""}`).join("\n") || "no events"}\n</calendar_today_and_tomorrow>`
      : "Calendar: not connected.",
    `Goals: ${target.focus ? `focus ${formatMinutes(target.focus)} a day (current streak ${focusStreak(target.focus, now)} days)` : "no focus goal"}; ${target.scroll ? `scroll budget ${formatMinutes(target.scroll)} a day` : "no scroll budget"}.`,
    `<todos_open>\n${openTodos.map((t) => `- ${t.text}${t.day ? ` (due ${t.day})` : ""}${t.priority ? ` [${priorityLabel(t.priority).toLowerCase()} priority]` : ""}`).join("\n") || "none"}\n</todos_open>`,
    `<todos_done_last_${HISTORY_DAYS}_days>\n${doneTodos.map((t) => `- ${t.text}`).join("\n") || "none"}\n</todos_done_last_${HISTORY_DAYS}_days>`,
    `<reminders_open date_time_text>\n${openReminders.map(reminderLine).join("\n") || "none"}\n</reminders_open>`,
    `<reminders_done_last_${HISTORY_DAYS}_days>\n${doneReminders.map(reminderLine).join("\n") || "none"}\n</reminders_done_last_${HISTORY_DAYS}_days>`,
    `<focus_sessions_today>\n${focusToday.join("\n") || "none"}\n</focus_sessions_today>`,
    `<daily_focus_and_scroll_last_${HISTORY_DAYS}_days>\n${days.join("\n")}\n</daily_focus_and_scroll_last_${HISTORY_DAYS}_days>`,
    trams && trams.length
      ? `<departures from="${STOP.name}">\n${trams
          .map((d) => `${d.line} to ${d.towards}: ${d.times.map((t) => `${Math.max(0, Math.round((Date.parse(t) - nowMs) / 60_000))} min`).join(", ")}`)
          .join("\n")}\n</departures>`
      : `Departures from ${STOP.name}: unavailable.`,
  ];

  return sections.join("\n\n");
}

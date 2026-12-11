import "server-only";

import { addDays, formatMinutes, localDay, startOfDay, startOfWeek } from "@/lib/dates";
import { sessionsSince } from "@/lib/focus";
import { focusStreak, goals } from "@/lib/goals";
import { priorityLabel } from "@/lib/priority";
import { notes } from "@/lib/notes";
import { SITES, scrollSince, type Site } from "@/lib/scroll";
import { tasks } from "@/lib/tasks";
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

  const [forecast, trams] = await Promise.all([weather(), departures()]);
  const target = goals();

  const allTasks = tasks(since);
  const openTasks = allTasks.filter((t) => !t.done);
  const doneTasks = allTasks.filter((t) => t.done);
  const recentNotes = notes().slice(0, 20);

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

  const taskLine = (t: (typeof allTasks)[number]) =>
    `[${t.id}] ${t.day ? `${t.day}${t.time ? ` ${t.time}` : ""}` : "no date"} — ${t.text}${t.priority ? ` [${priorityLabel(t.priority).toLowerCase()} priority]` : ""}${t.repeat && t.day ? ` (repeats: ${repeatLabel(t.repeat, t.day).toLowerCase()})` : ""}${t.project ? ` #${t.project}` : ""}`;
  const rain = forecast ? rainNote(forecast, now) : null;

  const sections = [
    `Now: ${now.toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })} (today is ${today}, week starts ${localDay(startOfWeek(now))}).`,
    forecast
      ? `Weather in ${PLACE.name}: ${forecast.temperature}° and ${forecast.condition}, high ${forecast.high}°, low ${forecast.low}°, rain chance ${forecast.rainChance}%, sunset ${forecast.sunset}.${rain ? ` Hourly forecast: ${rain.toLowerCase()}.` : ""}`
      : `Weather in ${PLACE.name}: unavailable.`,
    `Goals: ${target.focus ? `focus ${formatMinutes(target.focus)} a day (current streak ${focusStreak(target.focus, now)} days)` : "no focus goal"}; ${target.scroll ? `scroll budget ${formatMinutes(target.scroll)} a day` : "no scroll budget"}.`,
    `<tasks_open id_date_time_text>\n${openTasks.map(taskLine).join("\n") || "none"}\n</tasks_open>`,
    `<tasks_done_last_${HISTORY_DAYS}_days>\n${doneTasks.map(taskLine).join("\n") || "none"}\n</tasks_done_last_${HISTORY_DAYS}_days>`,
    `<notes newest_first>\n${recentNotes.map((n) => `--- edited ${n.updatedAt.slice(0, 10)}\n${n.body.slice(0, 1500)}`).join("\n") || "none"}\n</notes>`,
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

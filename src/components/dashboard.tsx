import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { FocusRunning } from "@/components/focus-running";
import {
  addDays,
  capitalize,
  formatMinutes,
  localDay,
  startOfDay,
  startOfWeek,
} from "@/lib/dates";
import { calendar, hasCalendar, type CalendarEvent } from "@/lib/calendar";
import { sessionsSince } from "@/lib/focus";
import { focusStreak, goals } from "@/lib/goals";
import { reminders, type Reminder } from "@/lib/reminders";
import { SITES, scrollSince, type Site } from "@/lib/scroll";
import { todos } from "@/lib/todos";
import { cn } from "@/lib/utils";
import { minutesWithin, week } from "@/lib/week";
import { clockNow, isOverdue, whenLabel } from "@/lib/when";

const LIVE_WINDOW_MS = 6 * 60 * 1000;

function Live({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-signal">
      <span className="relative flex size-1.5">
        <span className="absolute inset-0 animate-ping rounded-full bg-signal/60 motion-reduce:animate-none" />
        <span className="relative size-1.5 rounded-full bg-signal" />
      </span>
      {label}
    </span>
  );
}

function Tile({
  href,
  label,
  status,
  value,
  meta,
  children,
}: {
  href: string;
  label: string;
  status?: ReactNode;
  value: ReactNode;
  meta: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group/tile flex min-w-0 flex-col gap-5 rounded-2xl bg-card p-5 outline-none transition-colors duration-150 hover:bg-hover focus-visible:bg-hover sm:p-6"
    >
      <div className="flex h-5 items-center justify-between gap-2">
        <span className="eyebrow transition-colors group-hover/tile:text-foreground">
          {label}
        </span>
        {status}
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="figure truncate text-[2rem]">{value}</span>
        <span className="truncate text-sm text-muted-foreground">{meta}</span>
      </div>
      {children}
    </Link>
  );
}

function Meter({ value, max, over }: { value: number; max: number; over?: boolean }) {
  return (
    <div className="mt-auto h-1.5 overflow-hidden rounded-full bg-muted" role="presentation">
      <div
        className={cn("h-full rounded-full transition-[width] duration-500", over ? "bg-signal" : "bg-foreground")}
        style={{ width: `${Math.min(100, (value / max) * 100)}%` }}
      />
    </div>
  );
}

type Upcoming = { time: string; text: string; until?: string | null; now?: boolean };

function Later({ events }: { events: CalendarEvent[] }) {
  if (events.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1.5 pt-2 text-sm">
      {events.slice(0, 3).map((event) => (
        <li key={event.id} className="flex items-baseline gap-3">
          <span className="w-14 shrink-0 text-faint tabular-nums">{event.start ?? "All day"}</span>
          <span className="min-w-0 truncate text-muted-foreground">{event.title}</span>
        </li>
      ))}
      {events.length > 3 && <li className="text-faint">{events.length - 3} more events</li>}
    </ul>
  );
}

function Next({
  running,
  next,
  overdue,
  anytime,
  openTodos,
  today,
  later,
}: {
  running?: { end: string };
  next?: Upcoming;
  overdue: Reminder[];
  anytime: Reminder[];
  openTodos: number;
  today: string;
  later: CalendarEvent[];
}) {
  const label = running ? "Now" : "Next";
  let body: ReactNode;
  if (running) {
    body = (
      <>
        <FocusRunning end={running.end} />
        <p className="text-[0.9375rem] text-muted-foreground">
          {next
            ? `Then ${next.text} at ${next.time}`
            : "Nothing else scheduled today"}
        </p>
      </>
    );
  } else if (overdue.length > 0) {
    const first = overdue[0];
    body = (
      <>
        <p className="figure text-[2.75rem] text-signal">
          {whenLabel(first.day, first.time, today)}
        </p>
        <p className="text-[0.9375rem] text-pretty">
          {first.text}
          {overdue.length > 1 && (
            <span className="text-muted-foreground">
              {" "}
              and {overdue.length - 1} more overdue
            </span>
          )}
        </p>
      </>
    );
  } else if (next) {
    body = (
      <>
        <p className={cn("figure text-[2.75rem]", next.now && "text-signal")}>{next.now ? "Now" : next.time}</p>
        <p className="text-[0.9375rem] text-pretty">
          {next.text}
          {next.until && <span className="text-muted-foreground"> until {next.until}</span>}
        </p>
      </>
    );
  } else if (anytime.length > 0) {
    body = (
      <>
        <p className="figure text-[2.75rem]">Today</p>
        <p className="text-[0.9375rem] text-pretty">
          {anytime[0].text}
          {anytime.length > 1 && (
            <span className="text-muted-foreground">
              {" "}
              and {anytime.length - 1} more
            </span>
          )}
        </p>
      </>
    );
  } else if (openTodos > 0) {
    body = (
      <>
        <p className="figure text-[2.75rem]">
          {openTodos} {openTodos === 1 ? "todo" : "todos"}
        </p>
        <p className="text-[0.9375rem] text-muted-foreground">
          No reminders left today, just the list
        </p>
      </>
    );
  } else {
    body = (
      <>
        <p className="figure text-[2.75rem]">Free</p>
        <p className="text-[0.9375rem] text-muted-foreground">
          Nothing scheduled for the rest of today
        </p>
      </>
    );
  }

  return (
    <Link
      href={
        running
          ? "/focus"
          : !next && overdue.length === 0 && anytime.length === 0 && openTodos > 0
            ? "/todo"
            : "/reminders"
      }
      className="group/next flex flex-col gap-5 outline-none"
    >
      <span className="eyebrow transition-colors group-hover/next:text-foreground">
        {label}
      </span>
      <div className="flex flex-col gap-3">
        {body}
        <Later events={later} />
      </div>
    </Link>
  );
}

export async function Dashboard({ statement }: { statement: ReactNode }) {
  await connection();

  const now = new Date();
  const nowMs = now.getTime();
  const monday = startOfWeek(now);
  const dayStart = startOfDay(now);
  const today = localDay(now);
  const tomorrow = localDay(addDays(now, 1));
  const time = clockNow(now);

  const focusSessions = sessionsSince(monday);
  const focusDays = week(now, focusSessions);
  const focusToday = focusDays.find((d) => d.isToday)?.minutes ?? 0;
  const focusWeek = focusDays.reduce((sum, d) => sum + d.minutes, 0);
  const running = focusSessions.find(
    (s) => s.running && Date.parse(s.end) > nowMs,
  );

  const scrollSessions = scrollSince(monday);
  const scrollDays = week(now, scrollSessions);
  const scrollToday = scrollDays.find((d) => d.isToday)?.minutes ?? 0;
  const scrollWeek = scrollDays.reduce((sum, d) => sum + d.minutes, 0);
  const live = scrollSessions.findLast(
    (s) => s.running && nowMs - Date.parse(s.end) < LIVE_WINDOW_MS,
  );
  const topSite = (Object.keys(SITES) as Site[])
    .map((site) => ({
      site,
      minutes: minutesWithin(
        scrollSessions.filter((s) => s.site === site),
        dayStart.getTime(),
        nowMs + 1,
        nowMs,
      ),
    }))
    .sort((a, b) => b.minutes - a.minutes)[0];

  const allTodos = todos(dayStart);
  const openTodos = allTodos.filter((t) => !t.done);
  const doneTodos = allTodos.length - openTodos.length;

  const openReminders = reminders(dayStart).filter((r) => !r.done);
  const overdue = openReminders.filter((r) => isOverdue(r, today, time));
  const events = hasCalendar() ? await calendar(today) : [];
  const eventsToday = events.filter((e) => e.day === today && (e.end === null || e.end > time));
  const nextReminder = openReminders.find(
    (r) => r.day === today && r.time !== null && r.time > time,
  );
  const nextEvent = eventsToday.find((e) => e.start !== null);
  const next: Upcoming | undefined =
    nextEvent && (!nextReminder || nextEvent.start! <= nextReminder.time!)
      ? {
          time: nextEvent.start!,
          text: nextEvent.title,
          until: nextEvent.start! <= time ? nextEvent.end : null,
          now: nextEvent.start! <= time,
        }
      : nextReminder
        ? { time: nextReminder.time!, text: nextReminder.text }
        : undefined;
  const later = eventsToday.filter((e) => !(overdue.length === 0 && next?.text === e.title && next.time === e.start));
  const dueToday = openReminders.filter((r) => r.day <= today);
  const upcoming = openReminders.find((r) => !isOverdue(r, today, time) && !(r.day === today && r.time === null));
  const highTodos = openTodos.filter((t) => t.priority === 3).length;
  const dueTodos = openTodos.filter((t) => t.day !== null && t.day <= today).length;

  const target = goals();
  const streak = target.focus ? focusStreak(target.focus, now) : 0;
  const overBudget = target.scroll !== null && scrollToday > target.scroll;

  const minutes = (value: number) =>
    value > 0 ? capitalize(formatMinutes(value)) : "0 min";

  return (
    <div className="flex flex-col gap-14 sm:gap-16">
      <div className="grid gap-10 lg:grid-cols-4 lg:gap-0">
        <div className="min-w-0 lg:col-span-3 lg:pr-8">{statement}</div>
        <Next
          running={running}
          next={next}
          later={later}
          overdue={overdue}
          anytime={openReminders.filter(
            (r) => r.day === today && r.time === null,
          )}
          openTodos={openTodos.length}
          today={today}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile
          href="/focus"
          label="Focus"
          status={running && <Live label="Now" />}
          value={minutes(focusToday)}
          meta={
            target.focus
              ? [`Goal ${formatMinutes(target.focus)}`, streak > 0 && `${streak} ${streak === 1 ? "day" : "days"} in a row`]
                  .filter(Boolean)
                  .join(" · ")
              : `${capitalize(formatMinutes(focusWeek))} this week`
          }
        >
          {target.focus && <Meter value={focusToday} max={target.focus} />}
        </Tile>
        <Tile
          href="/focus"
          label="Scroll"
          status={live && <Live label={SITES[live.site]} />}
          value={minutes(scrollToday)}
          meta={
            target.scroll !== null ? (
              <span className={cn(overBudget && "font-medium text-signal")}>
                {overBudget
                  ? `${formatMinutes(scrollToday - target.scroll)} over budget`
                  : `${formatMinutes(target.scroll - scrollToday)} left of ${formatMinutes(target.scroll)}`}
              </span>
            ) : scrollToday > 0 && topSite ? (
              `Mostly ${SITES[topSite.site]}`
            ) : (
              `${capitalize(formatMinutes(scrollWeek))} this week`
            )
          }
        >
          {target.scroll !== null && <Meter value={scrollToday} max={target.scroll} over={overBudget} />}
        </Tile>
        <Tile
          href="/todo"
          label="Todo"
          status={
            highTodos > 0 && (
              <span className="text-xs font-medium text-signal">
                {highTodos} high
              </span>
            )
          }
          value={openTodos.length > 0 ? `${openTodos.length} open` : "Clear"}
          meta={
            dueTodos > 0
              ? `${dueTodos} due today · ${doneTodos} done`
              : doneTodos > 0
                ? `${doneTodos} done today`
                : openTodos.length > 0
                  ? "Nothing done yet"
                  : "Nothing on the list"
          }
        >
          {doneTodos + openTodos.length > 0 && <Meter value={doneTodos} max={doneTodos + openTodos.length} />}
        </Tile>
        <Tile
          href="/reminders"
          label="Reminders"
          status={
            overdue.length > 0 && (
              <span className="text-xs font-medium text-signal">
                {overdue.length} overdue
              </span>
            )
          }
          value={dueToday.length > 0 ? `${dueToday.length} today` : "None today"}
          meta={
            upcoming
              ? `Next: ${upcoming.text}, ${upcoming.day === tomorrow ? "tomorrow" : upcoming.day === today ? "today" : whenLabel(upcoming.day, null, today)}${upcoming.time ? ` ${upcoming.time}` : ""}`
              : "Nothing coming up"
          }
        />
      </div>
    </div>
  );
}

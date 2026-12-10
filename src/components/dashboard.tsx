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
import { sessionsSince } from "@/lib/focus";
import { reminders, type Reminder } from "@/lib/reminders";
import { SITES, scrollSince, type Site } from "@/lib/scroll";
import { todos } from "@/lib/todos";
import { cn } from "@/lib/utils";
import { minutesWithin, week, type Day } from "@/lib/week";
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

function Bars({ days, strong }: { days: Day[]; strong: boolean }) {
  const max = Math.max(1, ...days.map((d) => d.minutes));
  return (
    <div aria-hidden className="mt-auto flex h-8 items-end gap-1 sm:h-10">
      {days.map((day) => (
        <span
          key={day.key}
          style={{ height: `${Math.max(6, (day.minutes / max) * 100)}%` }}
          className={cn(
            "flex-1 rounded-xs transition-[height] duration-500 ease-out",
            day.isToday
              ? strong
                ? "bg-foreground"
                : "bg-muted-foreground"
              : day.minutes > 0
                ? "bg-foreground/15"
                : "bg-foreground/6",
          )}
        />
      ))}
    </div>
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
      className="group/tile flex min-w-0 flex-col gap-5 bg-card p-5 outline-none transition-colors duration-150 hover:bg-hover focus-visible:bg-hover sm:min-h-64 sm:p-6"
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

function Items({
  items,
  more,
  empty,
}: {
  items: Array<{ id: string; text: string; aside?: string; urgent?: boolean }>;
  more: number;
  empty: string;
}) {
  if (items.length === 0)
    return <p className="mt-auto text-sm text-faint">{empty}</p>;
  return (
    <ul className="mt-auto flex flex-col">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex items-baseline gap-3 border-t py-2 text-sm first:border-t-0"
        >
          <span
            aria-hidden
            className={cn(
              "size-1.5 shrink-0 -translate-y-px rounded-full",
              item.urgent ? "bg-signal" : "bg-foreground/20",
            )}
          />
          <span className="min-w-0 flex-1 truncate">{item.text}</span>
          {item.aside && (
            <span
              className={cn(
                "shrink-0 tabular-nums",
                item.urgent ? "font-medium text-signal" : "text-faint",
              )}
            >
              {item.aside}
            </span>
          )}
        </li>
      ))}
      {more > 0 && (
        <li className="border-t pt-2 text-sm text-faint">{more} more</li>
      )}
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
}: {
  running?: { end: string };
  next?: Reminder;
  overdue: Reminder[];
  anytime: Reminder[];
  openTodos: number;
  today: string;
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
        <p className="figure text-[2.75rem]">{next.time}</p>
        <p className="text-[0.9375rem] text-pretty">{next.text}</p>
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
      <div className="flex flex-col gap-3">{body}</div>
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
  const next = openReminders.find(
    (r) => r.day === today && r.time !== null && r.time > time,
  );
  const dueToday = openReminders.filter((r) => r.day <= today);
  const shownReminders = openReminders.slice(0, 4);

  const minutes = (value: number) =>
    value > 0 ? capitalize(formatMinutes(value)) : "0 min";

  return (
    <div className="flex flex-col gap-14 sm:gap-16">
      <div className="grid gap-10 lg:grid-cols-4 lg:gap-0">
        <div className="min-w-0 lg:col-span-3 lg:pr-8">{statement}</div>
        <Next
          running={running}
          next={next}
          overdue={overdue}
          anytime={openReminders.filter(
            (r) => r.day === today && r.time === null,
          )}
          openTodos={openTodos.length}
          today={today}
        />
      </div>

      <div className="grid gap-px border bg-border sm:grid-cols-2 lg:grid-cols-4">
        <Tile
          href="/focus"
          label="Focus"
          status={running && <Live label="Now" />}
          value={minutes(focusToday)}
          meta={`${capitalize(formatMinutes(focusWeek))} this week`}
        >
          <Bars days={focusDays} strong />
        </Tile>
        <Tile
          href="/focus"
          label="Scroll"
          status={live && <Live label={SITES[live.site]} />}
          value={minutes(scrollToday)}
          meta={
            scrollToday > 0 && topSite
              ? `Mostly ${SITES[topSite.site]}`
              : `${capitalize(formatMinutes(scrollWeek))} this week`
          }
        >
          <Bars days={scrollDays} strong={false} />
        </Tile>
        <Tile
          href="/todo"
          label="Todo"
          value={openTodos.length > 0 ? `${openTodos.length} open` : "Clear"}
          meta={
            doneTodos > 0
              ? `${doneTodos} done today`
              : openTodos.length > 0
                ? "Nothing done yet"
                : "Nothing on the list"
          }
        >
          <Items
            items={openTodos.slice(0, 4).map((t) => ({ id: t.id, text: t.text }))}
            more={openTodos.length - 4}
            empty="Add todos on the Todo page"
          />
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
            openReminders.length > dueToday.length
              ? `${openReminders.length - dueToday.length} coming up`
              : "Nothing coming up"
          }
        >
          <Items
            items={shownReminders.map((r) => ({
              id: r.id,
              text: r.text,
              aside:
                r.day === tomorrow
                  ? "Tomorrow"
                  : r.day === today
                    ? (r.time ?? "Today")
                    : whenLabel(r.day, r.time, today),
              urgent: isOverdue(r, today, time),
            }))}
            more={openReminders.length - shownReminders.length}
            empty="Nothing to remember"
          />
        </Tile>
      </div>
    </div>
  );
}

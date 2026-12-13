import { Clock01Icon, SmartPhone01Icon } from "@hugeicons/core-free-icons";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { FocusRunning } from "@/components/focus-running";
import { FocusControls } from "@/components/focus-controls";
import { Panel as RailPanel } from "@/components/item-row";
import { SECTION_TITLE } from "@/components/section";
import { ShowMore } from "@/components/show-more";
import { Badge } from "@/components/ui/badge";
import { WeekChart, type WeekPoint } from "@/components/week-chart";
import {
  capitalize,
  formatMinutes,
  startOfDay,
  startOfWeek,
} from "@/lib/dates";
import { pendingCommand } from "@/lib/commands";
import { sessionsSince, type FocusSession } from "@/lib/focus";
import { focusStreak, goals } from "@/lib/goals";
import { SITES, scrollSince, type Site } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import { chartMax, minutesWithin, week, type Day } from "@/lib/week";

const LIVE_WINDOW_MS = 6 * 60 * 1000;

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });

const minutes = (value: number) =>
  value > 0 ? capitalize(formatMinutes(value)) : "0 min";

function Panel({
  label,
  status,
  className,
  children,
}: {
  label: string;
  status?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-5", className)}>
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h2 className={SECTION_TITLE}>{label}</h2>
        {status}
      </div>
      {children}
    </section>
  );
}

function Figure({ value, meta }: { value: string; meta: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="figure text-[2.5rem]">{value}</p>
      <p className="text-[0.9375rem] text-muted-foreground">{meta}</p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="truncate text-[0.9375rem] font-medium tabular-nums">
        {value}
      </dd>
    </div>
  );
}

function Sessions({ items, nowMs }: { items: FocusSession[]; nowMs: number }) {
  if (items.length === 0)
    return (
      <p className="text-[0.9375rem] text-faint">
        No sessions yet. Start one from the Focus menu bar app.
      </p>
    );
  return (
    <ShowMore
      items={items.map((session) => {
        const live = session.running && Date.parse(session.end) > nowMs;
        const length =
          (Math.min(Date.parse(session.end), nowMs) -
            Date.parse(session.start)) /
          60_000;
        const state = live ? "live" : session.completed ? "done" : "stopped";
        const share = Math.max(
          0.03,
          Math.min(1, length / Math.max(1, session.plannedMinutes)),
        );
        return (
          <li
            key={session.id}
            className="flex flex-col gap-2.5 py-3 first:pt-0 last:pb-0"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[0.9375rem] font-medium tabular-nums">
                  {capitalize(formatMinutes(length))}
                  <span className="font-normal text-faint">
                    {" "}
                    of {formatMinutes(session.plannedMinutes)}
                  </span>
                </span>
                <span className="text-[0.8125rem] text-muted-foreground tabular-nums">
                  {clock(session.start)} – {live ? "now" : clock(session.end)}
                </span>
              </div>
              {state === "live" ? (
                <Badge variant="live" className="gap-1.5">
                  <span aria-hidden className="relative flex size-1.5">
                    <span className="absolute inset-0 animate-ping rounded-full bg-live/60 motion-reduce:animate-none" />
                    <span className="relative size-1.5 rounded-full bg-current" />
                  </span>
                  Now
                </Badge>
              ) : state === "done" ? (
                <Badge variant="positive">Done</Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground">
                  Stopped
                </Badge>
              )}
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-tint-strong">
              <div
                className={cn(
                  "h-full rounded-full transition-[width] duration-500 ease-out",
                  state === "live" && "bg-live",
                  state === "done" && "bg-positive",
                  state === "stopped" && "bg-foreground/25",
                )}
                style={{ width: `${share * 100}%` }}
              />
            </div>
          </li>
        );
      })}
    />
  );
}

function Sites({ items }: { items: Array<{ site: Site; minutes: number }> }) {
  const total = items.reduce((sum, s) => sum + s.minutes, 0);
  if (total === 0)
    return (
      <p className="text-[0.9375rem] text-faint">No scrolling this week.</p>
    );
  return (
    <ul className="flex flex-col gap-4">
      {items.map((item) => (
        <li key={item.site} className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-4 text-[0.9375rem]">
            <span>{SITES[item.site]}</span>
            <span className="text-sm text-muted-foreground tabular-nums">
              {capitalize(formatMinutes(item.minutes))}
              <span className="text-faint">
                {" "}
                · {Math.round((item.minutes / total) * 100)}%
              </span>
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-caution transition-[width] duration-500 ease-out"
              style={{ width: `${(item.minutes / total) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function average(days: Day[]) {
  const elapsed = days.filter((d) => !d.isFuture);
  return (
    days.reduce((sum, d) => sum + d.minutes, 0) / Math.max(1, elapsed.length)
  );
}

export async function FocusBoard() {
  await connection();

  const now = new Date();
  const nowMs = now.getTime();
  const monday = startOfWeek(now);
  const dayStart = startOfDay(now).getTime();

  const focusSessions = sessionsSince(monday);
  const scrollSessions = scrollSince(monday);
  const focusDays = week(now, focusSessions);
  const scrollDays = week(now, scrollSessions);
  const max = chartMax(focusDays, scrollDays);

  const focusToday = focusDays.find((d) => d.isToday)?.minutes ?? 0;
  const scrollToday = scrollDays.find((d) => d.isToday)?.minutes ?? 0;
  const focusWeek = focusDays.reduce((sum, d) => sum + d.minutes, 0);
  const scrollWeek = scrollDays.reduce((sum, d) => sum + d.minutes, 0);

  const running = focusSessions.findLast(
    (s) => s.running && Date.parse(s.end) > nowMs,
  );
  const live = scrollSessions.findLast(
    (s) => s.running && nowMs - Date.parse(s.end) < LIVE_WINDOW_MS,
  );
  const todaySessions = focusSessions
    .filter((s) => Date.parse(s.start) >= dayStart)
    .toReversed();
  const completed = todaySessions.filter((s) => s.completed).length;

  const bySite = (from: number) =>
    (Object.keys(SITES) as Site[])
      .map((site) => ({
        site,
        minutes: minutesWithin(
          scrollSessions.filter((s) => s.site === site),
          from,
          nowMs + 1,
          nowMs,
        ),
      }))
      .sort((a, b) => b.minutes - a.minutes);
  const sitesToday = bySite(dayStart).filter((s) => s.minutes > 0);
  const sitesWeek = bySite(monday.getTime());

  const best = focusDays
    .filter((d) => !d.isFuture)
    .reduce((top, d) => (d.minutes > top.minutes ? d : top), focusDays[0]);
  const ratio =
    focusWeek + scrollWeek > 0
      ? Math.round((focusWeek / (focusWeek + scrollWeek)) * 100)
      : null;

  const target = goals();
  const streak = target.focus ? focusStreak(target.focus, now) : 0;

  const data: WeekPoint[] = focusDays.map((day, index) => ({
    day: day.name.slice(0, 3),
    name: day.name,
    focus: Math.round(day.minutes * 10) / 10,
    scroll: Math.round(scrollDays[index].minutes * 10) / 10,
    isToday: day.isToday,
  }));

  return (
    <div className="flex flex-col gap-10 sm:gap-12">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="flex flex-col gap-3">
          <h1 className="font-display text-[2.25rem] leading-none tracking-tight sm:text-[2.75rem]">
            Focus
          </h1>
          <p className="text-[0.9375rem] text-muted-foreground">
            {minutes(focusToday)} focused today
            {target.focus ? ` of ${formatMinutes(target.focus)}` : ""}
            {streak > 0
              ? `, ${streak} ${streak === 1 ? "day" : "days"} in a row`
              : ""}
          </p>
        </div>
        <FocusControls
          running={Boolean(running)}
          waiting={pendingCommand(now) !== null}
        />
      </header>
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] xl:gap-12">
        <div className="flex min-w-0 flex-col gap-14">
          <div className="grid gap-x-16 gap-y-12 md:grid-cols-2">
            <Panel
              label="Focus today"
              status={
                running ? (
                  <FocusRunning end={running.end} />
                ) : (
                  <Badge variant="secondary">Not focusing</Badge>
                )
              }
            >
              <Figure
                value={minutes(focusToday)}
                meta={
                  todaySessions.length > 0
                    ? `${todaySessions.length} ${todaySessions.length === 1 ? "session" : "sessions"}, ${completed} completed`
                    : "No sessions yet"
                }
              />
            </Panel>
            <Panel
              label="Scroll today"
              status={
                live ? (
                  <Badge variant="caution" className="gap-1.5">
                    <span className="size-1.5 animate-pulse rounded-full bg-caution motion-reduce:animate-none" />
                    On {SITES[live.site]} now
                  </Badge>
                ) : (
                  <Badge variant="secondary">
                    {scrollToday > 0 ? "Not scrolling" : "Clean so far"}
                  </Badge>
                )
              }
            >
              <Figure
                value={minutes(scrollToday)}
                meta={
                  sitesToday.length > 0
                    ? sitesToday
                        .map(
                          (s) => `${SITES[s.site]} ${formatMinutes(s.minutes)}`,
                        )
                        .join(" · ")
                    : "Nothing scrolled today"
                }
              />
            </Panel>
          </div>

          <section className="flex flex-col gap-6">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className={SECTION_TITLE}>This week</h2>
              {ratio !== null && (
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground tabular-nums">
                    {ratio}%
                  </span>{" "}
                  of tracked time was focus
                </p>
              )}
            </div>
            <WeekChart data={data} max={max} />
            <dl className="grid grid-cols-2 gap-x-8 gap-y-6 pt-2 sm:grid-cols-3">
              <Stat label="Focus this week" value={minutes(focusWeek)} />
              <Stat label="Focus a day" value={minutes(average(focusDays))} />
              <Stat
                label="Best day"
                value={best && best.minutes > 0 ? best.name : "None yet"}
              />
              <Stat label="Scroll this week" value={minutes(scrollWeek)} />
              <Stat label="Scroll a day" value={minutes(average(scrollDays))} />
              <Stat
                label="Mostly"
                value={
                  sitesWeek[0] && sitesWeek[0].minutes > 0
                    ? SITES[sitesWeek[0].site]
                    : "Nowhere"
                }
              />
            </dl>
          </section>
        </div>
        <aside className="surface-soft flex min-w-0 flex-col gap-9 p-5 sm:p-6">
          <RailPanel title="Sessions today" icon={Clock01Icon}>
            <Sessions items={todaySessions} nowMs={nowMs} />
          </RailPanel>
          <RailPanel title="Scroll by site, this week" icon={SmartPhone01Icon}>
            <Sites items={sitesWeek.filter((s) => s.minutes > 0)} />
          </RailPanel>
        </aside>
      </div>
    </div>
  );
}

import { SmartPhone01Icon, Target02Icon } from "@hugeicons/core-free-icons";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { Countdown } from "@/components/countdown";
import { FocusControls } from "@/components/focus-controls";
import { TimeCard } from "@/components/time-card";
import { Card } from "@/components/section";
import { TodayNotes, TodayTasks } from "@/components/today-lists";
import {
  capitalize,
  formatMinutes,
  localDay,
  startOfDay,
  startOfWeek,
} from "@/lib/dates";
import { pendingCommand } from "@/lib/commands";
import { sessionsSince } from "@/lib/focus";
import { focusStreak, goals } from "@/lib/goals";
import { notes } from "@/lib/notes";
import { SITES, scrollSince, type Site } from "@/lib/scroll";
import { rankTasks } from "@/lib/task-order";
import { datedTasks, projects, tasks } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { minutesWithin, week } from "@/lib/week";
import { clockNow } from "@/lib/when";

const LIVE_WINDOW_MS = 6 * 60 * 1000;

function Live({
  title,
  on,
  tone = "live",
}: {
  title: string;
  on: boolean;
  tone?: "live" | "caution";
}) {
  return (
    <span className="inline-flex items-center gap-2">
      {title}
      {on && (
        <span aria-hidden className="relative flex size-1.5">
          <span
            className={cn(
              "absolute inset-0 animate-ping rounded-full motion-reduce:animate-none",
              tone === "live" ? "bg-live/60" : "bg-caution/70",
            )}
          />
          <span
            className={cn(
              "relative size-1.5 rounded-full",
              tone === "live" ? "bg-live" : "bg-caution",
            )}
          />
        </span>
      )}
    </span>
  );
}

const LIMIT = 6;
const NOTES = 8;

function Figure({
  value,
  meta,
  children,
}: {
  value: string;
  meta: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="figure truncate text-[1.5rem]">{value}</span>
        <span className="truncate text-sm text-muted-foreground">{meta}</span>
      </div>
      {children}
    </div>
  );
}

function Meter({
  value,
  max,
  over,
}: {
  value: number;
  max: number;
  over?: boolean;
}) {
  return (
    <div
      className="h-1 overflow-hidden rounded-full bg-muted"
      role="presentation"
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-500",
          over ? "bg-alert" : "bg-live",
        )}
        style={{ width: `${Math.min(100, (value / max) * 100)}%` }}
      />
    </div>
  );
}

export async function Dashboard({
  hero,
  transit,
}: {
  hero: ReactNode;
  transit: ReactNode;
}) {
  await connection();

  const now = new Date();
  const nowMs = now.getTime();
  const monday = startOfWeek(now);
  const dayStart = startOfDay(now);
  const today = localDay(now);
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

  const allTasks = tasks(dayStart);
  const openTasks = allTasks.filter((t) => !t.done);
  const allNotes = notes();
  const topTasks = [
    ...rankTasks(openTasks, today, time),
    ...allTasks.filter((t) => t.done),
  ];
  const noteItems = allNotes.slice(0, NOTES);

  const target = goals();
  const streak = target.focus ? focusStreak(target.focus, now) : 0;
  const overBudget = target.scroll !== null && scrollToday > target.scroll;

  const minutes = (value: number) =>
    value > 0 ? capitalize(formatMinutes(value)) : "0 min";

  const figures = (
    <>
      <Card
        plain
        href="/focus"
        title={<Live title="Focus" on={Boolean(running)} />}
        icon={Target02Icon}
        subtitle={target.focus ? `Goal ${formatMinutes(target.focus)}` : null}
      >
        <Figure
          value={minutes(focusToday)}
          meta={
            running ? (
              <span className="flex flex-col gap-0.5">
                <span className="text-foreground">Focusing now</span>
                <span>
                  <Countdown end={running.end} className="tabular-nums" /> left
                </span>
              </span>
            ) : streak > 0 ? (
              `${streak} ${streak === 1 ? "day" : "days"} in a row`
            ) : (
              `${capitalize(formatMinutes(focusWeek))} this week`
            )
          }
        >
          {target.focus && <Meter value={focusToday} max={target.focus} />}
        </Figure>
      </Card>
      <Card
        plain
        href="/focus"
        title={<Live title="Scroll" on={Boolean(live)} tone="caution" />}
        icon={SmartPhone01Icon}
        subtitle={
          target.scroll !== null
            ? `Budget ${formatMinutes(target.scroll)}`
            : null
        }
      >
        <Figure
          value={minutes(scrollToday)}
          meta={
            live ? (
              <span className="text-foreground">On {SITES[live.site]} now</span>
            ) : target.scroll !== null ? (
              <span className={cn(overBudget && "font-medium text-alert-ink")}>
                {overBudget
                  ? `${formatMinutes(scrollToday - target.scroll)} over budget`
                  : `${formatMinutes(target.scroll - scrollToday)} left`}
              </span>
            ) : scrollToday > 0 && topSite ? (
              `Mostly ${SITES[topSite.site]}`
            ) : (
              `${capitalize(formatMinutes(scrollWeek))} this week`
            )
          }
        >
          {target.scroll !== null && (
            <Meter value={scrollToday} max={target.scroll} over={overBudget} />
          )}
        </Figure>
      </Card>
    </>
  );

  return (
    <div className="grid items-start gap-x-16 gap-y-16 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] xl:gap-x-20 2xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="flex min-w-0 flex-col gap-12 lg:col-start-1 lg:row-start-1">
        {hero}
      </div>
      <aside
        aria-label="Right now"
        className="flex min-w-0 flex-col gap-4 md:max-lg:grid md:max-lg:grid-cols-2 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-9"
      >
        <div className="surface-soft p-6 md:max-lg:row-span-2 md:max-lg:flex md:max-lg:flex-col md:max-lg:justify-center">
          <TimeCard
            today={today}
            tasks={datedTasks(`${now.getFullYear() - 1}${today.slice(4)}`)}
            projects={projects()}
          />
        </div>
        <div className="surface-soft flex flex-col gap-5 p-6 md:max-lg:justify-between">
          <div className="grid grid-cols-2 items-start gap-x-6 gap-y-8">
            {figures}
          </div>
          <FocusControls
            compact
            running={Boolean(running)}
            waiting={pendingCommand(now) !== null}
          />
        </div>
        <div className="surface-soft p-6">{transit}</div>
      </aside>
      <div className="flex min-w-0 flex-col gap-18 lg:col-start-1 lg:row-start-2">
        <TodayTasks
          projects={projects()}
          items={topTasks}
          limit={LIMIT}
          today={today}
          now={time}
        />
        <TodayNotes items={noteItems} total={allNotes.length} now={nowMs} />
      </div>
    </div>
  );
}

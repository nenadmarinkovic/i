import { SparklesIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { hasAI } from "@/lib/ai";
import { Card } from "@/components/section";
import { TodayNotes, TodayTasks } from "@/components/today-lists";
import {
  addDays,
  capitalize,
  formatMinutes,
  localDay,
  startOfDay,
  startOfWeek,
} from "@/lib/dates";
import { sessionsSince } from "@/lib/focus";
import { focusStreak, goals } from "@/lib/goals";
import { notes } from "@/lib/notes";
import { SITES, scrollSince, type Site } from "@/lib/scroll";
import { rankTasks } from "@/lib/task-order";
import { projects, tasks } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { minutesWithin, week } from "@/lib/week";
import { clockNow } from "@/lib/when";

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

const LIMIT = 4;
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
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <span className="figure truncate text-[2rem]">{value}</span>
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
          over ? "bg-signal" : "bg-foreground",
        )}
        style={{ width: `${Math.min(100, (value / max) * 100)}%` }}
      />
    </div>
  );
}

export async function Dashboard({
  statement,
  summary,
  transit,
  links,
}: {
  statement: ReactNode;
  summary: ReactNode;
  transit: ReactNode;
  links: ReactNode;
}) {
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
        title="Focus"
        subtitle={
          running ? (
            <Live label="Focusing" />
          ) : target.focus ? (
            `Goal ${formatMinutes(target.focus)}`
          ) : (
            "Today"
          )
        }
      >
        <Figure
          value={minutes(focusToday)}
          meta={
            streak > 0
              ? `${streak} ${streak === 1 ? "day" : "days"} in a row`
              : `${capitalize(formatMinutes(focusWeek))} this week`
          }
        >
          {target.focus && <Meter value={focusToday} max={target.focus} />}
        </Figure>
      </Card>
      <Card
        plain
        href="/focus"
        title="Scroll"
        subtitle={
          live ? (
            <Live label={`On ${SITES[live.site]}`} />
          ) : target.scroll !== null ? (
            `Budget ${formatMinutes(target.scroll)}`
          ) : (
            "Today"
          )
        }
      >
        <Figure
          value={minutes(scrollToday)}
          meta={
            target.scroll !== null ? (
              <span className={cn(overBudget && "font-medium text-signal")}>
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
    <div className="flex flex-col gap-16">
      <div className="min-w-0">{statement}</div>

      <div className="grid gap-x-16 gap-y-16 lg:grid-cols-2">
        <section
          aria-labelledby="day-heading"
          className="flex h-full min-w-0 flex-col gap-5"
        >
          <div className="flex min-h-8 items-center">
            <h2 id="day-heading" className="text-[0.9375rem] font-medium">
              Your day
            </h2>
          </div>
          {summary}
          <p className="mt-auto flex h-5 items-center gap-1.5 text-sm text-muted-foreground">
            <HugeiconsIcon
              icon={SparklesIcon}
              size={15}
              strokeWidth={1.75}
              aria-hidden
              className={hasAI() ? "text-signal" : "text-faint"}
            />
            {hasAI()
              ? "Written by AI from your tasks, focus and scroll time"
              : "Add an Anthropic key for a written summary"}
          </p>
        </section>
        <div className="grid min-w-0 grid-cols-2 items-start gap-x-8 gap-y-14 sm:gap-x-16">
          {figures}
        </div>
      </div>

      <div className="grid gap-x-16 gap-y-16 lg:grid-cols-2">
        <div className="min-w-0">
          <TodayTasks
            projects={projects()}
            items={topTasks}
            limit={LIMIT}
            today={today}
            tomorrow={tomorrow}
            now={time}
          />
        </div>
        <div className="min-w-0">
          <TodayNotes items={noteItems} total={allNotes.length} now={nowMs} />
        </div>
      </div>

      <div className="grid gap-x-16 gap-y-16 lg:grid-cols-2">
        <div className="min-w-0">{transit}</div>
        <div className="min-w-0">{links}</div>
      </div>
    </div>
  );
}

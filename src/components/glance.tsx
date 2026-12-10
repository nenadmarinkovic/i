import { connection } from "next/server";
import Link from "next/link";
import type { ReactNode } from "react";

import {
  capitalize,
  formatMinutes,
  localDay,
  startOfDay,
  startOfWeek,
} from "@/lib/dates";
import { sessionsSince } from "@/lib/focus";
import { reminders } from "@/lib/reminders";
import { SITES, scrollSince, type Site } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import { minutesWithin, week, type Day } from "@/lib/week";
import { clockNow, isOverdue } from "@/lib/when";

const LIVE_WINDOW_MS = 6 * 60 * 1000;

function Bars({ days, tone }: { days: Day[]; tone: "focus" | "scroll" }) {
  const max = Math.max(1, ...days.map((d) => d.minutes));
  return (
    <div aria-hidden className="flex h-7 items-end gap-1">
      {days.map((day) => (
        <span
          key={day.key}
          style={{ height: `${Math.max(8, (day.minutes / max) * 100)}%` }}
          className={cn(
            "flex-1 rounded-[3px] transition-[height] duration-500 ease-out",
            day.isToday
              ? tone === "focus"
                ? "bg-foreground"
                : "bg-muted-foreground/70"
              : day.minutes > 0
                ? "bg-foreground/12"
                : "bg-foreground/6",
          )}
        />
      ))}
    </div>
  );
}

function Tile({
  className,
  href,
  label,
  status,
  value,
  meta,
  children,
}: {
  className?: string;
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
      className={cn(
        "group flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-4 outline-none transition-[border-color,box-shadow,translate] duration-200 ease-out hover:-translate-y-px hover:border-foreground/15 hover:shadow-[0_4px_16px_-8px_rgb(0_0_0/0.12)] focus-visible:ring-3 focus-visible:ring-ring/35 active:translate-y-0",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow">{label}</span>
        {status}
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="figure truncate text-[1.625rem]">{value}</span>
        <span className="truncate text-sm text-muted-foreground">{meta}</span>
      </div>
      {children}
    </Link>
  );
}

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

export async function Glance() {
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
  const focusing = focusSessions.some(
    (s) => s.running && Date.parse(s.end) > nowMs,
  );
  const focusWeek = focusDays.reduce((sum, d) => sum + d.minutes, 0);

  const scrollSessions = scrollSince(monday);
  const scrollDays = week(now, scrollSessions);
  const scrollToday = scrollDays.find((d) => d.isToday)?.minutes ?? 0;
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

  const open = reminders(dayStart).filter((r) => !r.done);
  const overdue = open.filter((r) => isOverdue(r, today, time));
  const next = open.find(
    (r) => r.day === today && r.time !== null && r.time > time,
  );
  const restToday = open.filter(
    (r) => r.day === today && !isOverdue(r, today, time),
  ).length;

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <Tile
        href="/focus"
        label="Focus"
        status={focusing && <Live label="Now" />}
        value={focusToday > 0 ? capitalize(formatMinutes(focusToday)) : "0 min"}
        meta={`${capitalize(formatMinutes(focusWeek))} this week`}
      >
        <Bars days={focusDays} tone="focus" />
      </Tile>
      <Tile
        href="/focus"
        label="Scroll"
        status={live && <Live label={SITES[live.site]} />}
        value={
          scrollToday > 0 ? capitalize(formatMinutes(scrollToday)) : "0 min"
        }
        meta={
          scrollToday > 0 && topSite
            ? `Mostly ${SITES[topSite.site]}`
            : "Clean so far"
        }
      >
        <Bars days={scrollDays} tone="scroll" />
      </Tile>
      <Tile
        className="col-span-2 sm:col-span-1"
        href="/reminders"
        label="Up next"
        status={
          overdue.length > 0 && (
            <span className="text-xs font-medium text-signal">
              {overdue.length} overdue
            </span>
          )
        }
        value={
          next
            ? next.time
            : overdue.length > 0
              ? (overdue[0].time ?? "Today")
              : "Free"
        }
        meta={
          next
            ? next.text
            : overdue.length > 0
              ? overdue[0].text
              : restToday > 0
                ? `${restToday} for today, no time set`
                : "Nothing scheduled today"
        }
      />
    </div>
  );
}

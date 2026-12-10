import { connection } from "next/server";

import { Stats } from "@/components/section";
import { WeekChart } from "@/components/week-chart";
import {
  capitalize,
  formatMinutes,
  startOfDay,
  startOfWeek,
} from "@/lib/dates";
import { sessionsSince } from "@/lib/focus";
import { SITES, scrollSince, type Site } from "@/lib/scroll";
import { chartMax, minutesWithin, week } from "@/lib/week";

const LIVE_WINDOW_MS = 6 * 60 * 1000;

export async function Scroll() {
  await connection();

  const now = new Date();
  const nowMs = now.getTime();
  const sessions = scrollSince(startOfWeek(now));
  const days = week(now, sessions);
  const max = chartMax(days, week(now, sessionsSince(startOfWeek(now))));
  const todayMinutes = days.find((d) => d.isToday)?.minutes ?? 0;
  const weekMinutes = days.reduce((sum, d) => sum + d.minutes, 0);

  const dayStart = startOfDay(now).getTime();
  const bySite = (Object.keys(SITES) as Site[])
    .map((site) => ({
      site,
      minutes: minutesWithin(
        sessions.filter((s) => s.site === site),
        dayStart,
        nowMs + 1,
        nowMs,
      ),
    }))
    .filter((s) => s.minutes > 0);

  const live = sessions.findLast(
    (s) => s.running && nowMs - Date.parse(s.end) < LIVE_WINDOW_MS,
  );

  const elapsed = days.filter((d) => !d.isFuture);
  const weekBySite = (Object.keys(SITES) as Site[])
    .map((site) => ({
      site,
      minutes: minutesWithin(
        sessions.filter((s) => s.site === site),
        startOfWeek(now).getTime(),
        nowMs + 1,
        nowMs,
      ),
    }))
    .sort((a, b) => b.minutes - a.minutes);
  const top = weekBySite[0];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="flex items-baseline gap-2">
          <span className="figure text-[2.25rem]">
            {capitalize(formatMinutes(todayMinutes))}
          </span>
          <span className="text-[0.9375rem] text-muted-foreground">
            scrolled today
            {bySite.length > 0 && (
              <span className="text-faint">
                {" "}
                ·{" "}
                {bySite
                  .map((s) => `${SITES[s.site]} ${formatMinutes(s.minutes)}`)
                  .join(", ")}
              </span>
            )}
          </span>
        </p>
        {live ? (
          <p className="inline-flex h-8 items-center gap-2 rounded-full bg-signal/10 px-3 text-sm font-medium text-signal">
            <span className="relative flex size-2">
              <span className="absolute inset-0 animate-ping rounded-full bg-signal/60 motion-reduce:animate-none" />
              <span className="relative size-2 rounded-full bg-signal" />
            </span>
            On {SITES[live.site]} now
          </p>
        ) : (
          <p className="inline-flex h-8 items-center rounded-full bg-muted px-3 text-sm text-muted-foreground">
            {todayMinutes > 0 ? "Not scrolling" : "Clean so far"}
          </p>
        )}
      </div>

      <WeekChart
        days={days}
        label="Scroll"
        color="color-mix(in oklab, var(--muted-foreground) 22%, transparent)"
        todayColor="color-mix(in oklab, var(--muted-foreground) 75%, transparent)"
        max={max}
      />

      <Stats
        items={[
          { label: "This week", value: capitalize(formatMinutes(weekMinutes)) },
          {
            label: "Daily average",
            value: capitalize(
              formatMinutes(weekMinutes / Math.max(1, elapsed.length)),
            ),
          },
          {
            label: "Mostly",
            value: top && top.minutes > 0 ? SITES[top.site] : "Nowhere",
          },
        ]}
      />
    </div>
  );
}

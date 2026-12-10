import { connection } from "next/server";

import { WeekChart } from "@/components/week-chart";
import { capitalize, formatMinutes, startOfDay, startOfWeek } from "@/lib/dates";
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

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <p className="font-display text-[1.75rem] leading-none font-medium tracking-tight tabular-nums">
          {capitalize(formatMinutes(todayMinutes))}
          <span className="ml-2 text-base font-normal tracking-normal text-muted-foreground">
            today
          </span>
        </p>
        <p className="text-sm text-muted-foreground tabular-nums">
          {live ? (
            <span className="font-medium text-foreground">
              On {SITES[live.site]} now
            </span>
          ) : bySite.length > 0 ? (
            bySite
              .map((s) => `${SITES[s.site]} ${formatMinutes(s.minutes)}`)
              .join(" · ")
          ) : (
            "None today"
          )}
        </p>
      </div>

      <WeekChart days={days} label="Scroll" color="color-mix(in oklab, var(--muted-foreground) 55%, transparent)" max={max} />

      <p className="text-sm text-muted-foreground">
        This week {formatMinutes(weekMinutes)}
      </p>
    </div>
  );
}

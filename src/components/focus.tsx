import { connection } from "next/server";

import { FocusRunning } from "@/components/focus-running";
import { Stats } from "@/components/section";
import { WeekChart } from "@/components/week-chart";
import { capitalize, formatMinutes, startOfWeek } from "@/lib/dates";
import { sessionsSince } from "@/lib/focus";
import { scrollSince } from "@/lib/scroll";
import { chartMax, week } from "@/lib/week";

export async function Focus() {
  await connection();

  const now = new Date();
  const sessions = sessionsSince(startOfWeek(now));
  const running = sessions.findLast(
    (s) => s.running && Date.parse(s.end) > now.getTime(),
  );
  const days = week(now, sessions);
  const max = chartMax(days, week(now, scrollSince(startOfWeek(now))));
  const todayMinutes = days.find((d) => d.isToday)?.minutes ?? 0;
  const elapsed = days.filter((d) => !d.isFuture);
  const weekMinutes = days.reduce((sum, d) => sum + d.minutes, 0);
  const best = elapsed.reduce(
    (top, d) => (d.minutes > top.minutes ? d : top),
    elapsed[0],
  );
  const sessionsToday = sessions.filter(
    (s) => Date.parse(s.start) >= new Date(now).setHours(0, 0, 0, 0),
  ).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="flex items-baseline gap-2">
          <span className="figure text-[2.25rem]">
            {capitalize(formatMinutes(todayMinutes))}
          </span>
          <span className="text-[0.9375rem] text-muted-foreground">
            focused today
            {sessionsToday > 0 && (
              <span className="text-faint">
                {" "}
                · {sessionsToday} {sessionsToday === 1 ? "session" : "sessions"}
              </span>
            )}
          </span>
        </p>
        {running ? (
          <FocusRunning end={running.end} />
        ) : (
          <p
            className="inline-flex h-8 items-center rounded-full bg-muted px-3 text-sm text-muted-foreground"
            title="Start a session from the Focus menu bar app"
          >
            Not focusing
          </p>
        )}
      </div>

      <WeekChart
        days={days}
        label="Focus"
        color="color-mix(in oklab, var(--foreground) 16%, transparent)"
        todayColor={running ? "var(--signal)" : "var(--foreground)"}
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
            label: "Best day",
            value: best && best.minutes > 0 ? best.name : "None yet",
          },
        ]}
      />
    </div>
  );
}

import { connection } from "next/server";

import { FocusRunning } from "@/components/focus-running";
import { WeekBars } from "@/components/week-bars";
import { formatMinutes, startOfWeek } from "@/lib/dates";
import { sessionsSince } from "@/lib/focus";
import { week } from "@/lib/week";

export async function Focus() {
  await connection();

  const now = new Date();
  const sessions = sessionsSince(startOfWeek(now));
  const running = sessions.findLast(
    (s) => s.running && Date.parse(s.end) > now.getTime(),
  );
  const days = week(now, sessions);
  const todayMinutes = days.find((d) => d.isToday)?.minutes ?? 0;
  const weekMinutes = days.reduce((sum, d) => sum + d.minutes, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <p className="font-display text-[1.75rem] leading-none font-medium tracking-tight tabular-nums">
          {formatMinutes(todayMinutes)}
          <span className="ml-2 text-base font-normal tracking-normal text-muted-foreground">
            today
          </span>
        </p>
        {running ? (
          <FocusRunning end={running.end} />
        ) : (
          <p className="text-sm text-muted-foreground">Not focusing</p>
        )}
      </div>

      <WeekBars
        days={days}
        label="Focus time this week"
        fill="bg-foreground"
        todayFill={running ? "bg-signal" : undefined}
      />

      <p className="text-sm text-muted-foreground">
        This week {formatMinutes(weekMinutes)}
      </p>
    </div>
  );
}

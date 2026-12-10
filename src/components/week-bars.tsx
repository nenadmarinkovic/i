import { Hint } from "@/components/hint";
import { formatMinutes } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Day } from "@/lib/week";

export function WeekBars({
  days,
  label,
  fill,
  todayFill,
}: {
  days: Day[];
  label: string;
  fill: string;
  todayFill?: string;
}) {
  const max = Math.max(120, ...days.map((d) => d.minutes));

  return (
    <ol className="grid grid-cols-7 gap-2" aria-label={label}>
      {days.map((day) => (
        <li key={day.key}>
          <Hint label={`${day.name} · ${formatMinutes(day.minutes)}`}>
            <div className="flex cursor-default flex-col items-center gap-2 outline-none" tabIndex={0}>
              <div className="flex h-16 w-full items-end">
                <div
                  className={cn(
                    "w-full rounded-[3px] transition-colors",
                    day.minutes >= 1 ? (day.isToday && todayFill) || fill : day.isFuture ? "bg-border/50" : "bg-border",
                  )}
                  style={{ height: day.minutes >= 1 ? `${Math.max(6, (day.minutes / max) * 100)}%` : "3px" }}
                />
              </div>
              <span className={cn("text-xs", day.isToday ? "font-medium text-foreground" : "text-muted-foreground")}>
                {day.name.slice(0, 3)}
              </span>
            </div>
          </Hint>
        </li>
      ))}
    </ol>
  );
}

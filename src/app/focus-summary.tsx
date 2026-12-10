import { connection } from "next/server";

import { sessionsSince } from "@/lib/focus";

const DAYS = 7;

// Days follow the server's local time zone: set TZ (e.g. TZ=Europe/Belgrade) on the VPS.
function startOfDay(date: Date) {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
}

function addDays(date: Date, days: number) {
  const day = new Date(date);
  day.setDate(day.getDate() + days);
  return day;
}

function overlapMinutes(start: number, end: number, from: number, to: number) {
  return Math.max(0, Math.min(end, to) - Math.max(start, from)) / 60_000;
}

function formatMinutes(minutes: number) {
  const m = Math.floor(minutes);
  if (m < 60) return `${m} min`;
  return m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export async function FocusSummary() {
  await connection();

  const today = startOfDay(new Date());
  const first = addDays(today, -(DAYS - 1));
  const sessions = sessionsSince(first);

  const days = Array.from({ length: DAYS }, (_, i) => {
    const from = addDays(first, i);
    const to = addDays(from, 1);
    const minutes = sessions.reduce(
      (sum, s) => sum + overlapMinutes(Date.parse(s.start), Date.parse(s.end), from.getTime(), to.getTime()),
      0,
    );
    return { from, minutes };
  });

  const todayMinutes = days[days.length - 1].minutes;
  const max = Math.max(60, ...days.map((d) => d.minutes));

  return (
    <div className="flex flex-col gap-3">
      <p>{todayMinutes > 0 ? `${formatMinutes(todayMinutes)} today` : "No focus time yet today"}</p>
      <ol className="flex h-12 items-end gap-1.5" aria-label="Focus time, last 7 days">
        {days.map(({ from, minutes }) => {
          const label = from.toLocaleDateString("en", { weekday: "short" });
          return (
            <li key={from.toISOString()} className="flex flex-1 flex-col items-center gap-1" title={`${label}: ${formatMinutes(minutes)}`}>
              <div
                className="w-full rounded-sm bg-foreground"
                style={{ height: `${Math.max(2, (minutes / max) * 32)}px`, opacity: minutes > 0 ? 1 : 0.15 }}
              />
              <span className="text-xs text-muted-foreground">{label[0]}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

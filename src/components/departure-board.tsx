"use client";

import { useEffect, useState } from "react";

import type { Departures } from "@/lib/transit";
import { cn } from "@/lib/utils";

function minutesUntil(iso: string, now: number) {
  return Math.max(0, Math.floor((Date.parse(iso) - now) / 60_000));
}

export function DepartureBoard({ items }: { items: Departures[] }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);

  return (
    <ul className="-mx-3 flex flex-col">
      {items.map((item) => {
        const upcoming = item.times
          .filter((time) => Date.parse(time) > now - 30_000)
          .map((time) => minutesUntil(time, now));
        const [first, ...rest] = upcoming;
        const soon = first !== undefined && first <= 1;
        return (
          <li
            key={item.key}
            className="grid h-12 grid-cols-[1.75rem_minmax(0,1fr)_auto_4.5rem] items-center gap-3 rounded-lg px-3 transition-colors hover:bg-hover"
          >
            <span className="flex h-6 items-center justify-center rounded-md bg-[#e3000f] text-xs font-bold text-white">
              {item.line}
            </span>
            <span className="truncate text-[0.9375rem]" title={item.towards}>
              {item.towards}
            </span>
            <span className="hidden text-right text-sm text-faint tabular-nums sm:block" suppressHydrationWarning>
              {rest.length > 0 && `then ${rest.slice(0, 2).join(" · ")}`}
            </span>
            <span className="flex items-baseline justify-end gap-1 tabular-nums" suppressHydrationWarning>
              {first === undefined ? (
                <span className="text-faint">–</span>
              ) : first === 0 ? (
                <span className="font-semibold text-signal">now</span>
              ) : (
                <>
                  <span className={cn("text-lg font-semibold", soon && "text-signal")}>{first}</span>
                  <span className="text-sm text-muted-foreground">min</span>
                </>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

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
    <ul className="grid gap-px border bg-border sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => {
        const upcoming = item.times
          .filter((time) => Date.parse(time) > now - 30_000)
          .map((time) => minutesUntil(time, now));
        const [first, ...rest] = upcoming;
        return (
          <li
            key={item.key}
            className="flex items-center gap-4 bg-card px-4 py-4 sm:px-6"
          >
            <span className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-md bg-[#e3000f] px-1.5 text-sm font-bold text-white">
              {item.line}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-[0.9375rem]">{item.towards}</span>
              <span className="truncate text-sm text-faint tabular-nums" suppressHydrationWarning>
                {rest.length > 0 ? `then ${rest.slice(0, 3).join(", ")} min` : "Last one for now"}
              </span>
            </div>
            <span
              className={cn(
                "figure shrink-0 text-[1.75rem]",
                first !== undefined && first <= 1 && "text-signal",
              )}
              suppressHydrationWarning
            >
              {first === undefined ? (
                "–"
              ) : first === 0 ? (
                "now"
              ) : (
                <>
                  {first}
                  <span className="ml-1 text-base font-normal tracking-normal text-muted-foreground">
                    min
                  </span>
                </>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

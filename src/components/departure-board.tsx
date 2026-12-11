"use client";

import type { Departures } from "@/lib/transit";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

function minutesUntil(iso: string, now: number) {
  return Math.max(0, Math.floor((Date.parse(iso) - now) / 60_000));
}

export function DepartureBoard({ items }: { items: Departures[] }) {
  const now = useNow(10_000);

  return (
    <ul className="flex flex-col">
      {items.map((item) => {
        const upcoming =
          now === null
            ? []
            : item.times
                .filter((time) => Date.parse(time) > now - 30_000)
                .map((time) => minutesUntil(time, now));
        const [first, ...rest] = upcoming;
        const soon = first !== undefined && first <= 1;
        return (
          <li
            key={item.key}
            className="grid h-14 grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-3.5"
          >
            <span className="flex h-8 items-center justify-center rounded-lg bg-[#e3000f] text-sm font-bold text-white">
              {item.line}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span
                className="truncate text-sm leading-tight text-muted-foreground"
                title={item.towards}
              >
                {item.towards}
              </span>
              <span
                className="truncate text-xs text-faint tabular-nums"
              >
                {now === null
                  ? "\u00a0"
                  : rest.length > 0
                    ? `then ${rest.slice(0, 2).join(" · ")} min`
                    : "No later departures"}
              </span>
            </span>
            <span
              className="flex items-baseline justify-end gap-1 tabular-nums"
            >
              {first === undefined ? (
                <span className="text-faint">–</span>
              ) : first === 0 ? (
                <span className="text-xl font-medium tracking-tight text-signal-ink">
                  now
                </span>
              ) : (
                <>
                  <span
                    className={cn(
                      "text-xl font-medium tracking-tight",
                      soon && "text-signal-ink",
                    )}
                  >
                    {first}
                  </span>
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

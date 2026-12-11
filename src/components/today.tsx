import {
  ArrowDown02Icon,
  ArrowUp02Icon,
  DropletIcon,
  SunsetIcon,
  UmbrellaIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { Clock } from "@/components/clock";
import { skyIcon } from "@/lib/sky";
import { PLACE, rainNote, weather } from "@/lib/weather";

function greeting(now: Date) {
  const hour = now.getHours();
  if (hour < 5) return "Late night";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export async function Today({
  summary,
  name,
  clock = true,
}: {
  summary?: ReactNode;
  name?: string;
  clock?: boolean;
}) {
  await connection();
  const now = new Date();
  const forecast = await weather();
  const weekday = now.toLocaleDateString("en-GB", { weekday: "long" });
  const date = now.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
  });

  const rain = forecast ? rainNote(forecast, now) : null;
  const stats = forecast
    ? [
        { icon: ArrowUp02Icon, label: "High", value: `${forecast.high}°` },
        { icon: ArrowDown02Icon, label: "Low", value: `${forecast.low}°` },
        { icon: DropletIcon, label: "Rain", value: `${forecast.rainChance}%` },
        { icon: SunsetIcon, label: "Sunset", value: forecast.sunset },
      ]
    : [];

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex min-w-0 items-center justify-between gap-12">
        <div className="flex min-w-0 flex-col gap-5">
          <p className="text-[0.9375rem] font-medium text-foreground">
            {name ? `${greeting(now)}, ${name}` : greeting(now)}
          </p>
          <h1 className="font-display text-[2rem] leading-tight font-normal tracking-tight sm:text-[2.75rem] sm:leading-[1.1]">
            <span className="block">
              {weekday} {date}.
            </span>
            {forecast ? (
              <span className="block text-pretty">
                <span className="whitespace-nowrap text-signal-ink">
                  <HugeiconsIcon
                    icon={skyIcon(forecast.sky, forecast.isDay)}
                    strokeWidth={1.75}
                    aria-hidden
                    className="mr-1.5 inline size-[1.1em] translate-y-[-0.1em] align-middle"
                  />
                  {forecast.temperature}°
                </span>{" "}
                <span className="text-muted-foreground">
                  and {forecast.condition} in {PLACE.name}.
                </span>
              </span>
            ) : (
              <span className="block text-muted-foreground">
                No weather right now.
              </span>
            )}
          </h1>
          {summary}
        </div>
        {clock && <Clock className="size-40 shrink-0 max-md:hidden lg:size-46" />}
      </div>
      {stats.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground tabular-nums">
          {stats.map((stat) => (
            <li
              key={stat.label}
              className="inline-flex items-center gap-1.5"
              title={stat.label}
            >
              <HugeiconsIcon
                icon={stat.icon}
                size={15}
                strokeWidth={1.75}
                aria-hidden
                className="text-faint"
              />
              <span className="sr-only">{stat.label}</span>
              {stat.value}
            </li>
          ))}
          {rain && (
            <li className="inline-flex items-center gap-1.5 font-medium text-signal-ink">
              <HugeiconsIcon
                icon={UmbrellaIcon}
                size={15}
                strokeWidth={1.75}
                aria-hidden
              />
              {rain}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

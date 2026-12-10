import { ArrowDown02Icon, ArrowUp02Icon, DropletIcon, SunsetIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { connection } from "next/server";

import { capitalize } from "@/lib/dates";
import { skyIcon } from "@/lib/sky";
import { PLACE, weather } from "@/lib/weather";

export async function Today() {
  await connection();
  const now = new Date();
  const forecast = await weather();
  const weekday = now.toLocaleDateString("en-GB", { weekday: "long" });
  const date = now.toLocaleDateString("en-GB", { day: "numeric", month: "long" });

  const stats = forecast
    ? [
        { icon: ArrowUp02Icon, label: "High", value: `${forecast.high}°` },
        { icon: ArrowDown02Icon, label: "Low", value: `${forecast.low}°` },
        { icon: DropletIcon, label: "Rain", value: `${forecast.rainChance}%` },
        { icon: SunsetIcon, label: "Sunset", value: forecast.sunset },
      ]
    : [];

  return (
    <section aria-label="Today" className="flex flex-col gap-7">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div className="flex flex-col gap-3">
          <p className="text-xs font-medium tracking-widest text-muted-foreground uppercase">{weekday}</p>
          <h2 className="font-serif text-[2.5rem] leading-none font-normal tracking-tight sm:text-5xl">{date}</h2>
          <p className="text-[1.0625rem] text-muted-foreground">
            {forecast ? (
              <>
                {capitalize(forecast.condition)} in {PLACE.name}.
              </>
            ) : (
              "No weather right now."
            )}
          </p>
        </div>
        {forecast && (
          <div className="flex items-center gap-4">
            <span className="flex size-16 items-center justify-center rounded-2xl bg-signal/10 text-signal">
              <HugeiconsIcon icon={skyIcon(forecast.sky, forecast.isDay)} size={34} strokeWidth={1.5} />
            </span>
            <span className="font-display text-5xl leading-none font-medium tracking-tight tabular-nums">
              {forecast.temperature}°
            </span>
          </div>
        )}
      </div>
      {stats.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {stats.map((stat) => (
            <li
              key={stat.label}
              className="inline-flex h-9 items-center gap-2 rounded-full border bg-card px-3.5 text-sm tabular-nums"
            >
              <HugeiconsIcon icon={stat.icon} size={16} strokeWidth={1.75} className="text-muted-foreground" />
              <span className="text-muted-foreground">{stat.label}</span>
              <span className="font-medium">{stat.value}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export async function HeaderWeather() {
  await connection();
  const forecast = await weather();
  if (!forecast) return null;

  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground tabular-nums">
      <HugeiconsIcon icon={skyIcon(forecast.sky, forecast.isDay)} size={18} strokeWidth={1.75} className="text-signal" />
      <span className="font-medium text-foreground">{forecast.temperature}°</span>
      <span className="hidden sm:inline">{PLACE.name}</span>
    </p>
  );
}

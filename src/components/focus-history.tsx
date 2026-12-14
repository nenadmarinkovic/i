"use client";

import { useState } from "react";

import { SECTION_TITLE } from "@/components/section";
import { ViewTabs } from "@/components/view-tabs";
import { WeekChart, type WeekPoint } from "@/components/week-chart";
import { capitalize, formatMinutes } from "@/lib/dates";

export type HistoryPoint = WeekPoint & {
  sites: Record<string, number>;
  counts: boolean;
};

const RANGES = [
  { value: "week", label: "This week" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
] as const;

type Range = (typeof RANGES)[number]["value"];

const minutes = (value: number) =>
  value > 0 ? capitalize(formatMinutes(value)) : "0 min";

function chartMax(points: WeekPoint[]) {
  const top = Math.max(60, ...points.flatMap((p) => [p.focus, p.scroll]));
  return Math.ceil(top / 30) * 30;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="truncate text-[0.9375rem] font-medium tabular-nums">
        {value}
      </dd>
    </div>
  );
}

export function FocusHistory({
  week,
  history,
}: {
  week: HistoryPoint[];
  history: HistoryPoint[];
}) {
  const [range, setRange] = useState<Range>("week");
  const points = range === "week" ? week : history.slice(-Number(range));
  const counted = points.filter((p) => p.counts);

  const focus = points.reduce((sum, p) => sum + p.focus, 0);
  const scroll = points.reduce((sum, p) => sum + p.scroll, 0);
  const ratio =
    focus + scroll > 0 ? Math.round((focus / (focus + scroll)) * 100) : null;
  const best = counted.reduce<HistoryPoint | null>(
    (top, p) => (p.focus > (top?.focus ?? 0) ? p : top),
    null,
  );
  const bySite = new Map<string, number>();
  for (const p of points)
    for (const [site, value] of Object.entries(p.sites))
      bySite.set(site, (bySite.get(site) ?? 0) + value);
  const mostly = [...bySite].sort((a, b) => b[1] - a[1])[0];
  const days = Math.max(1, counted.length);
  const span = range === "week" ? "this week" : `in ${range} days`;

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h2 className={SECTION_TITLE}>
          {range === "week" ? "This week" : `Last ${range} days`}
        </h2>
        <ViewTabs
          id="focus-history"
          label="Range"
          value={range}
          onChange={setRange}
          dense
          tabs={RANGES.map((r) => ({ value: r.value, label: r.label }))}
        />
      </div>
      {ratio !== null && (
        <p className="-mt-3 text-sm text-muted-foreground">
          <span className="font-medium text-foreground tabular-nums">
            {ratio}%
          </span>{" "}
          of tracked time was focus
        </p>
      )}
      <WeekChart data={points} max={chartMax(points)} />
      <dl className="grid grid-cols-2 gap-x-8 gap-y-6 pt-2 sm:grid-cols-3">
        <Stat label={`Focus ${span}`} value={minutes(focus)} />
        <Stat label="Focus a day" value={minutes(focus / days)} />
        <Stat
          label="Best day"
          value={best && best.focus > 0 ? best.name : "None yet"}
        />
        <Stat label={`Scroll ${span}`} value={minutes(scroll)} />
        <Stat label="Scroll a day" value={minutes(scroll / days)} />
        <Stat
          label="Mostly"
          value={mostly && mostly[1] > 0 ? mostly[0] : "Nowhere"}
        />
      </dl>
    </section>
  );
}

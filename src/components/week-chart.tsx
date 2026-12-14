"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { capitalize, formatMinutes } from "@/lib/dates";

export type WeekPoint = {
  day: string;
  name: string;
  focus: number;
  scroll: number;
  isToday: boolean;
};

const config = {
  focus: { label: "Focus", color: "var(--live)" },
  scroll: { label: "Scroll", color: "var(--caution)" },
} satisfies ChartConfig;

type Key = keyof typeof config;

function axis(value: number) {
  if (value === 0) return "0";
  return value % 60 === 0 ? `${value / 60}h` : `${value}m`;
}

function ticks(max: number) {
  const step = max >= 120 ? 60 : 30;
  return Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step);
}

export function WeekChart({ data, max }: { data: WeekPoint[]; max: number }) {
  const dense = data.length > 7;
  return (
    <div className="flex flex-col gap-5">
      <ul className="flex items-center gap-5 text-sm text-muted-foreground">
        {(Object.keys(config) as Key[]).map((key) => (
          <li key={key} className="inline-flex items-center gap-2">
            <span
              aria-hidden
              className="size-2.5 rounded-xs"
              style={{ background: config[key].color }}
            />
            {config[key].label}
          </li>
        ))}
      </ul>
      <ChartContainer
        config={config}
        className="aspect-auto h-60 w-full"
        aria-label={dense ? `Focus and scroll time over the last ${data.length} days` : "Focus and scroll time this week"}
      >
        <BarChart
          data={data}
          accessibilityLayer
          margin={{ top: 4, right: 0, bottom: 0, left: 0 }}
          barCategoryGap={dense ? "12%" : "24%"}
          barGap={dense ? 0 : 2}
        >
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="day"
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            interval={dense ? "preserveStartEnd" : 0}
            minTickGap={dense ? 24 : 0}
            tick={({ x, y, payload, index }) => (
              <text
                x={x}
                y={y}
                dy={12}
                textAnchor="middle"
                className={
                  data[index]?.isToday
                    ? "fill-foreground text-xs font-medium"
                    : "fill-faint text-xs"
                }
              >
                {payload.value}
              </text>
            )}
          />
          <YAxis
            domain={[0, max]}
            ticks={ticks(max)}
            tickFormatter={axis}
            tickLine={false}
            axisLine={false}
            width={32}
            tick={{ className: "fill-faint text-xs" }}
          />
          <ChartTooltip
            cursor={{ fill: "var(--muted)", radius: 6, opacity: 0.6 }}
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) => payload?.[0]?.payload?.name}
                formatter={(value, name) => (
                  <div className="flex w-full min-w-32 items-center justify-between gap-6">
                    <span className="inline-flex items-center gap-2 text-muted-foreground">
                      <span
                        className="size-2 rounded-xs"
                        style={{ background: config[name as Key]?.color }}
                      />
                      {config[name as Key]?.label}
                    </span>
                    <span className="font-medium text-foreground tabular-nums">
                      {capitalize(formatMinutes(Number(value)))}
                    </span>
                  </div>
                )}
              />
            }
          />
          {(Object.keys(config) as Key[]).map((key) => (
            <Bar
              key={key}
              dataKey={key}
              fill={`var(--color-${key})`}
              radius={dense ? [2, 2, 0, 0] : [4, 4, 1, 1]}
              minPointSize={2}
              animationDuration={550}
              animationEasing="ease-out"
            />
          ))}
        </BarChart>
      </ChartContainer>
    </div>
  );
}

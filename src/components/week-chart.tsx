"use client";

import { Bar, BarChart, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { capitalize, formatMinutes } from "@/lib/dates";
import type { Day } from "@/lib/week";

export function WeekChart({
  days,
  label,
  color,
  todayColor,
  max,
}: {
  days: Day[];
  label: string;
  color: string;
  todayColor?: string;
  max: number;
}) {
  const config = { minutes: { label, color } } satisfies ChartConfig;
  const data = days.map((day) => ({
    day: day.name.slice(0, 3),
    name: day.name,
    minutes: Math.round(day.minutes * 10) / 10,
    fill: day.isToday && todayColor ? todayColor : "var(--color-minutes)",
  }));

  return (
    <ChartContainer
      config={config}
      className="aspect-auto h-36 w-full"
      aria-label={label}
    >
      <BarChart
        data={data}
        accessibilityLayer
        margin={{ top: 4, right: 0, bottom: 0, left: 0 }}
        barCategoryGap="22%"
      >
        <XAxis
          dataKey="day"
          tickLine={false}
          axisLine={false}
          tickMargin={10}
          tick={({ x, y, payload, index }) => (
            <text
              x={x}
              y={y}
              dy={12}
              textAnchor="middle"
              className={
                days[index]?.isToday
                  ? "fill-foreground font-medium"
                  : "fill-faint"
              }
            >
              {payload.value}
            </text>
          )}
        />
        <YAxis hide domain={[0, max]} />
        <ChartTooltip
          cursor={{ fill: "var(--muted)", radius: 6, opacity: 0.6 }}
          content={
            <ChartTooltipContent
              hideIndicator
              labelFormatter={(_, payload) => payload?.[0]?.payload?.name}
              formatter={(value) => (
                <span className="font-medium text-foreground tabular-nums">
                  {capitalize(formatMinutes(Number(value)))}
                </span>
              )}
            />
          }
        />
        <Bar
          dataKey="minutes"
          radius={[5, 5, 2, 2]}
          minPointSize={2}
          animationDuration={550}
          animationEasing="ease-out"
        />
      </BarChart>
    </ChartContainer>
  );
}

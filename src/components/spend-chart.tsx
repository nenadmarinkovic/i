"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatMoney } from "@/lib/usage-parse";

export type SpendPoint = { day: string; label: string; name: string; amount: number };

const config = { amount: { label: "Spent", color: "var(--live)" } } satisfies ChartConfig;

export function SpendChart({ data }: { data: SpendPoint[] }) {
  return (
    <ChartContainer config={config} className="aspect-auto h-48 w-full" aria-label="Claude spending per day this month">
      <BarChart data={data} accessibilityLayer margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap="18%">
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tickMargin={10}
          interval="preserveStartEnd"
          minTickGap={16}
          tick={{ className: "fill-faint text-xs" }}
        />
        <YAxis
          tickFormatter={(value: number) => (value === 0 ? "0" : formatMoney(value).replace(/\.00$/, ""))}
          tickLine={false}
          axisLine={false}
          width={44}
          tick={{ className: "fill-faint text-xs" }}
        />
        <ChartTooltip
          cursor={{ fill: "var(--muted)", radius: 6, opacity: 0.6 }}
          content={
            <ChartTooltipContent
              hideIndicator
              labelFormatter={(_, payload) => payload?.[0]?.payload?.name}
              formatter={(value) => (
                <div className="flex w-full min-w-28 items-center justify-between gap-6">
                  <span className="text-muted-foreground">Spent</span>
                  <span className="font-medium text-foreground tabular-nums">{formatMoney(Number(value))}</span>
                </div>
              )}
            />
          }
        />
        <Bar dataKey="amount" fill="var(--color-amount)" radius={[4, 4, 1, 1]} minPointSize={2} animationDuration={550} animationEasing="ease-out" />
      </BarChart>
    </ChartContainer>
  );
}

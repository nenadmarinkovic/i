"use client";

import { useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

let mounted: number | null = null;

function subscribe(onChange: () => void) {
  const resync = () => {
    if (document.visibilityState !== "visible") return;
    mounted = Date.now();
    onChange();
  };
  document.addEventListener("visibilitychange", resync);
  return () => document.removeEventListener("visibilitychange", resync);
}

function hand(period: number, elapsed: number) {
  return {
    animation: `clock-hand ${period}s linear -${elapsed % period}s infinite`,
    transformBox: "view-box",
    transformOrigin: "50px 50px",
  } as const;
}

const TICKS = Array.from({ length: 60 }, (_, i) => i);

const NUMBERS = Array.from({ length: 12 }, (_, i) => {
  const angle = ((i + 1) * Math.PI) / 6;
  return {
    value: i + 1,
    x: +(50 + 37 * Math.sin(angle)).toFixed(2),
    y: +(50 - 37 * Math.cos(angle)).toFixed(2),
  };
});

export function Clock({ className }: { className?: string }) {
  const start = useSyncExternalStore(
    subscribe,
    () => (mounted ??= Date.now()),
    () => null,
  );

  const date = start === null ? null : new Date(start);
  const elapsed = date
    ? date.getHours() * 3600 +
      date.getMinutes() * 60 +
      date.getSeconds() +
      date.getMilliseconds() / 1000
    : 0;

  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={
        date
          ? `Clock, ${date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`
          : "Clock"
      }
      className={cn("aspect-square", className)}
    >
      <circle
        cx="50"
        cy="50"
        r="49"
        fill="none"
        strokeWidth="0.6"
        className="stroke-border"
      />
      {TICKS.map((i) => (
        <line
          key={i}
          x1="50"
          y1="4"
          x2="50"
          y2={i % 5 === 0 ? 7 : 6}
          transform={`rotate(${i * 6} 50 50)`}
          strokeWidth={i % 5 === 0 ? 0.7 : 0.45}
          strokeLinecap="round"
          className="stroke-faint"
        />
      ))}
      {NUMBERS.map((n) => (
        <text
          key={n.value}
          x={n.x}
          y={n.y}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="8.5"
          className="fill-muted-foreground font-sans"
        >
          {n.value}
        </text>
      ))}
      {date && (
        <g key={start} strokeLinecap="round">
          <g style={hand(43200, elapsed)}>
            <line
              x1="50"
              y1="50"
              x2="50"
              y2="27"
              strokeWidth="2.6"
              className="stroke-foreground"
            />
          </g>
          <g style={hand(3600, elapsed)}>
            <line
              x1="50"
              y1="50"
              x2="50"
              y2="13"
              strokeWidth="1.8"
              className="stroke-foreground"
            />
          </g>
          <g style={hand(60, elapsed)}>
            <line
              x1="50"
              y1="57"
              x2="50"
              y2="10"
              strokeWidth="0.7"
              className="stroke-signal"
            />
            <circle cx="50" cy="50" r="1.6" className="fill-signal" />
          </g>
        </g>
      )}
    </svg>
  );
}

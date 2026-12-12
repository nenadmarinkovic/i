import type { CSSProperties } from "react";

import { cn } from "@/lib/utils";

const TONES = ["bg-positive", "bg-live", "bg-caution", "bg-positive/60", "bg-live/60"];

function particles(count: number, reach: number) {
  return Array.from({ length: count }, (_, i) => ({
    angle: (360 / count) * i + (i % 2 ? 8 : -5),
    distance: reach + ((i * 7) % 4) * Math.round(reach / 5),
    size: i % 3 === 0 ? 5 : 4,
    delay: (i % 4) * 25,
    tone: TONES[i % TONES.length],
    round: i % 3 !== 1,
  }));
}

export function CelebrationBurst({
  count = 14,
  reach = 22,
  className,
}: {
  count?: number;
  reach?: number;
  className?: string;
}) {
  return (
    <span aria-hidden className={cn("pointer-events-none absolute motion-reduce:hidden", className)}>
      {particles(count, reach).map((p, i) => (
        <span
          key={i}
          className={cn(
            "absolute opacity-0 animate-[celebrate-particle_800ms_cubic-bezier(0.2,0.7,0.3,1)_forwards]",
            p.tone,
            p.round ? "rounded-full" : "rounded-[1px]",
          )}
          style={
            {
              width: p.size,
              height: p.round ? p.size : p.size * 1.8,
              marginLeft: -p.size / 2,
              marginTop: -p.size / 2,
              animationDelay: `${p.delay}ms`,
              "--angle": `${p.angle}deg`,
              "--distance": `${p.distance}px`,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

"use client";

import { Countdown } from "@/components/countdown";

export function FocusRunning({ end }: { end: string }) {
  return (
    <p className="inline-flex h-8 items-center gap-2 rounded-full border border-live/20 bg-live-soft px-3 text-sm font-medium text-live-ink">
      <span className="relative flex size-2">
        <span className="absolute inset-0 animate-ping rounded-full bg-live/60 motion-reduce:animate-none" />
        <span className="relative size-2 rounded-full bg-live" />
      </span>
      Focusing
      <Countdown end={end} className="tabular-nums opacity-75" />
    </p>
  );
}

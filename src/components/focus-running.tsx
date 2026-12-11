"use client";

import { Countdown } from "@/components/countdown";

export function FocusRunning({ end }: { end: string }) {
  return (
    <p className="inline-flex h-8 items-center gap-2 rounded-full bg-signal/10 px-3 text-sm font-medium text-signal-ink">
      <span className="relative flex size-2">
        <span className="absolute inset-0 animate-ping rounded-full bg-signal/60 motion-reduce:animate-none" />
        <span className="relative size-2 rounded-full bg-signal" />
      </span>
      Focusing
      <Countdown end={end} className="tabular-nums opacity-75" />
    </p>
  );
}

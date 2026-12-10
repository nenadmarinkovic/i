"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

function countdown(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export function FocusRunning({ end }: { end: string }) {
  const router = useRouter();
  const endMs = Date.parse(end);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= endMs) {
        clearInterval(timer);
        router.refresh();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [endMs, router]);

  return (
    <p className="inline-flex items-center gap-2 text-sm font-medium">
      <span className="relative flex size-2">
        <span className="absolute inset-0 animate-ping rounded-full bg-signal/60 motion-reduce:animate-none" />
        <span className="relative size-2 rounded-full bg-signal" />
      </span>
      Focusing
      <span className="text-muted-foreground tabular-nums" suppressHydrationWarning>
        {countdown(endMs - now)} left
      </span>
    </p>
  );
}

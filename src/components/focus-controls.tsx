"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

import { startFocus, stopFocus } from "@/app/actions";
import { Button } from "@/components/ui/button";

const LENGTHS = [
  { minutes: 25, label: "25 min" },
  { minutes: 50, label: "50 min" },
  { minutes: 120, label: "2 h" },
];

export function FocusControls({ running, waiting }: { running: boolean; waiting: boolean }) {
  const [pending, startTransition] = useTransition();
  const busy = pending || waiting;
  const router = useRouter();

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(timer);
  }, [waiting, router]);

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {running ? (
        <Button size="lg" disabled={busy} onClick={() => startTransition(() => stopFocus())} className="h-11 rounded-full px-5 text-[0.9375rem]">
          Stop focus
        </Button>
      ) : (
        LENGTHS.map((length) => (
          <Button
            key={length.minutes}
            size="lg"
            variant={length.minutes === 25 ? "default" : "secondary"}
            disabled={busy}
            className="h-11 rounded-full px-5 text-[0.9375rem]"
            onClick={() => startTransition(() => startFocus(length.minutes))}
          >
            Focus {length.label}
          </Button>
        ))
      )}
      {busy && <span className="w-full text-right text-sm text-faint">Waiting for your Mac…</span>}
    </div>
  );
}

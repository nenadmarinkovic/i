"use client";

import { StopCircleIcon, Target02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { startFocus, stopFocus } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

const LENGTHS = [
  { minutes: 25, label: "25 min" },
  { minutes: 50, label: "50 min" },
  { minutes: 120, label: "2 h" },
];

export function FocusControls({
  running,
  waiting,
}: {
  running: boolean;
  waiting: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [chosen, setChosen] = useState<number | null>(null);
  const busy = pending || waiting;
  const router = useRouter();

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(timer);
  }, [waiting, router]);

  const button = "h-11 gap-2 rounded-full px-5 text-[0.9375rem]";

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {running ? (
        <Button
          size="lg"
          disabled={busy}
          onClick={() => startTransition(() => stopFocus())}
          className={button}
        >
          {busy ? (
            <Spinner size={18} />
          ) : (
            <HugeiconsIcon icon={StopCircleIcon} size={18} strokeWidth={1.75} />
          )}
          Stop focus
        </Button>
      ) : (
        LENGTHS.map((length) => (
          <Button
            key={length.minutes}
            size="lg"
            variant={length.minutes === 25 ? "default" : "secondary"}
            disabled={busy}
            className={button}
            onClick={() => {
              setChosen(length.minutes);
              startTransition(() => startFocus(length.minutes));
            }}
          >
            {busy && chosen === length.minutes ? (
              <Spinner size={18} />
            ) : (
              <HugeiconsIcon icon={Target02Icon} size={18} strokeWidth={1.75} />
            )}
            {length.label}
          </Button>
        ))
      )}
      {busy && (
        <span
          role="status"
          className="flex w-full items-center justify-end gap-2 text-sm text-muted-foreground"
        >
          <Spinner size={14} className="text-faint" />
          Waiting for your Mac
        </span>
      )}
    </div>
  );
}

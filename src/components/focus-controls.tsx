"use client";

import { StopCircleIcon, Target02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { startFocus, stopFocus } from "@/app/actions";
import { runAction } from "@/lib/run-action";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

const LENGTHS = [
  { minutes: 25, label: "25 min" },
  { minutes: 50, label: "50 min" },
  { minutes: 120, label: "2 h" },
];

export function FocusControls({
  running,
  waiting,
  compact = false,
}: {
  running: boolean;
  waiting: boolean;
  compact?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [chosen, setChosen] = useState<number | null>(null);
  const [expected, setExpected] = useState<boolean | null>(null);
  if (expected !== null && expected === running) setExpected(null);
  const settling = expected !== null && expected !== running;
  const busy = pending || waiting || settling;
  const router = useRouter();

  useEffect(() => {
    if (!waiting && !settling) return;
    const timer = setInterval(() => router.refresh(), 1500);
    return () => clearInterval(timer);
  }, [waiting, settling, router]);

  useEffect(() => {
    if (!settling) return;
    const timer = setTimeout(() => setExpected(null), 30_000);
    return () => clearTimeout(timer);
  }, [settling]);

  useEffect(() => {
    const wake = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
    };
  }, [router]);

  const expect = (next: boolean) => setExpected(next);

  const button = compact
    ? "h-10 gap-2 rounded-full px-4 text-sm"
    : "h-11 gap-2 rounded-full px-5 text-[0.9375rem]";
  const icon = compact ? 15 : 18;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2",
        compact ? "flex-col items-stretch gap-3" : "justify-end",
      )}
    >
      <div
        className={cn(
          "flex items-center gap-2",
          compact ? "flex-nowrap" : "contents",
        )}
      >
        {running ? (
          <Button
            size={compact ? "sm" : "lg"}
            disabled={busy}
            onClick={() => {
              expect(false);
              startTransition(() =>
                runAction(stopFocus).then((result) => {
                  if (!result.ok) setExpected(null);
                }),
              );
            }}
            className={cn(button, compact && "w-full")}
          >
            {busy ? (
              <Spinner size={icon} />
            ) : (
              <HugeiconsIcon
                icon={StopCircleIcon}
                size={icon}
                strokeWidth={1.75}
              />
            )}
            Stop focus
          </Button>
        ) : (
          LENGTHS.map((length) => (
            <Button
              key={length.minutes}
              size={compact ? "sm" : "lg"}
              variant={
                compact
                  ? length.minutes === 25
                    ? "default"
                    : "secondary"
                  : length.minutes === 25
                    ? "default"
                    : "secondary"
              }
              disabled={busy}
              className={cn(
                button,
                compact && length.minutes === 25 && "flex-1",
                !compact &&
                  length.minutes !== 25 &&
                  "bg-(--segment) shadow-(--segment-shadow) hover:bg-hover",
              )}
              onClick={() => {
                setChosen(length.minutes);
                expect(true);
                startTransition(() =>
                  runAction(() => startFocus(length.minutes)).then((result) => {
                    if (!result.ok) setExpected(null);
                  }),
                );
              }}
            >
              {busy && chosen === length.minutes ? (
                <Spinner size={icon} />
              ) : (
                (!compact || length.minutes === 25) && (
                  <HugeiconsIcon
                    icon={Target02Icon}
                    size={icon}
                    strokeWidth={1.75}
                  />
                )
              )}
              {compact && length.minutes === 25
                ? `Focus ${length.label}`
                : length.label}
            </Button>
          ))
        )}
      </div>
      {busy && (
        <span
          role="status"
          className={cn(
            "flex w-full items-center gap-2 text-sm text-muted-foreground",
            compact ? "justify-start" : "justify-end",
          )}
        >
          <Spinner size={14} className="text-faint" />
          Waiting for your Mac
        </span>
      )}
    </div>
  );
}

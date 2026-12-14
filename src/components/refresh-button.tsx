"use client";

import { RefreshIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

import { refreshOps } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function RefreshButton({ action = refreshOps }: { action?: () => Promise<void> }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  return (
    <Button
      variant="ghost"
      disabled={refreshing}
      onClick={() =>
        startRefresh(async () => {
          await action().catch(() => router.refresh());
        })
      }
      className="h-11 gap-2 rounded-full bg-(--segment) pr-5 pl-4 text-[0.9375rem] shadow-(--segment-shadow) transition-[background-color,scale] duration-200 hover:bg-hover active:scale-[0.97]"
    >
      <HugeiconsIcon
        icon={RefreshIcon}
        strokeWidth={1.75}
        className={cn("size-4.5", refreshing && "animate-spin")}
      />
      {refreshing ? "Refreshing…" : "Refresh"}
    </Button>
  );
}

export function Poll({ every }: { every: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, every);
    return () => clearInterval(timer);
  }, [router, every]);
  return null;
}

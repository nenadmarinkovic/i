"use client";

import { RefreshIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function RefreshButton() {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={refreshing}
      onClick={() => startRefresh(() => router.refresh())}
    >
      <HugeiconsIcon
        icon={RefreshIcon}
        strokeWidth={2}
        data-icon="inline-start"
        className={cn(refreshing && "animate-spin")}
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

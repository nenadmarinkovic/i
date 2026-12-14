"use client";

import { ArrowDown01Icon, ArrowUp01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";

export function ShowMore({
  items,
  step = 5,
}: {
  items: ReactNode[];
  step?: number;
}) {
  const [shown, setShown] = useState(step);
  const rest = items.length - shown;
  const expanded = rest <= 0 && items.length > step;
  if (rest <= 0 && !expanded) return <ol className="flex flex-col">{items}</ol>;
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex flex-col">{items.slice(0, shown)}</ol>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setShown(expanded ? step : (n) => n + step)}
        className="-ml-2.5 gap-1.5 self-start rounded-full text-muted-foreground hover:text-foreground"
      >
        <HugeiconsIcon
          icon={expanded ? ArrowUp01Icon : ArrowDown01Icon}
          size={16}
          strokeWidth={2}
        />
        {expanded ? "Hide" : `${Math.min(step, rest)} more`}
      </Button>
    </div>
  );
}

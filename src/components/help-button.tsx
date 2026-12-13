"use client";

import { HelpCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Keys } from "@/components/item-row";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function HelpButton({ title, items }: { title: string; items: Array<[string, string]> }) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={title}
        className="flex size-11 items-center justify-center rounded-full text-muted-foreground outline-none transition-[background-color,color,scale] duration-200 hover:bg-tint hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/35 active:scale-[0.96] data-popup-open:bg-tint-strong data-popup-open:text-foreground"
      >
        <HugeiconsIcon icon={HelpCircleIcon} size={20} strokeWidth={1.75} />
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-72 gap-4 p-4">
        <p className="text-[0.8125rem] font-medium text-muted-foreground">{title}</p>
        <Keys items={items} />
      </PopoverContent>
    </Popover>
  );
}

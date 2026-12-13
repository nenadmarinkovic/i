"use client";

import { Search01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";

export function PaletteButton() {
  return (
    <Button
      variant="ghost"
      onClick={() => window.dispatchEvent(new Event("i:palette"))}
      aria-label="Open command palette"
      className="gap-2 rounded-full text-muted-foreground hover:text-foreground max-sm:size-9 max-sm:px-0"
    >
      <HugeiconsIcon icon={Search01Icon} size={16} strokeWidth={1.75} />
      <span className="max-sm:hidden">Search</span>
      <Kbd className="max-sm:hidden">⌘K</Kbd>
    </Button>
  );
}

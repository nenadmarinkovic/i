"use client";

import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import type { ReactNode } from "react";

import { TabPill } from "@/components/motion";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

export type ViewTab<T extends string> = {
  value: T;
  label: string;
  icon?: IconSvgElement;
  extra?: ReactNode;
};

export function ViewTabs<T extends string>({
  id,
  label,
  value,
  onChange,
  tabs,
  dense = false,
  disabled = false,
}: {
  id: string;
  label: string;
  value: T;
  onChange: (value: T) => void;
  tabs: Array<ViewTab<T>>;
  dense?: boolean;
  disabled?: boolean;
}) {
  return (
    <ToggleGroup
      value={[value]}
      onValueChange={(next) =>
        next.length && onChange(next[next.length - 1] as T)
      }
      spacing={1}
      aria-label={label}
      disabled={disabled}
      className={cn(
        "rounded-full bg-tint-strong p-0.5",
        disabled && "pointer-events-none opacity-50",
      )}
    >
      {tabs.map((tab) => (
        <ToggleGroupItem
          key={tab.value}
          value={tab.value}
          className={cn(
            "relative isolate h-7 gap-1.5 rounded-full text-[0.8125rem] font-normal text-muted-foreground transition-colors duration-200 hover:bg-transparent hover:text-foreground active:opacity-70 aria-pressed:bg-transparent aria-pressed:text-foreground",
            dense ? "px-2.5" : "px-3",
          )}
        >
          {value === tab.value && <TabPill id={id} raised />}
          {tab.icon && (
            <HugeiconsIcon icon={tab.icon} size={14} strokeWidth={1.75} />
          )}
          {tab.label}
          {tab.extra}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

import { PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { ComponentProps, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  summary,
  action,
}: {
  title: string;
  summary: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-[2.25rem] leading-none tracking-tight sm:text-[2.75rem]">
          {title}
        </h1>
        <p className="text-[0.9375rem] text-muted-foreground">{summary}</p>
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </header>
  );
}

export function AddButton({
  children,
  className,
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <Button
      size="lg"
      {...props}
      className={cn(
        "h-11 gap-2 rounded-full pr-5 pl-4 text-[0.9375rem] transition-[background-color,scale] duration-200 hover:bg-primary/85 active:scale-[0.97]",
        className,
      )}
    >
      <HugeiconsIcon
        icon={PlusSignIcon}
        strokeWidth={2}
        className="size-4.5"
      />
      {children}
    </Button>
  );
}

"use client";

import { useSyncExternalStore } from "react";
import { Moon02Icon, Sun03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const noSubscribe = () => () => {};

export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );

  const dark = mounted && resolvedTheme === "dark";
  const label = dark ? "Light theme" : "Dark theme";

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={label}
      title={label}
      className={cn("text-muted-foreground", className)}
    >
      <HugeiconsIcon
        icon={dark ? Sun03Icon : Moon02Icon}
        strokeWidth={1.75}
        className="size-4.5 transition-transform duration-300"
      />
    </Button>
  );
}

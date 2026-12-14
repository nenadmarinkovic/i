"use client";

import { useSyncExternalStore } from "react";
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
      <svg
        viewBox="0 0 24 24"
        className={cn(
          "size-4.5 transition-transform duration-300",
          dark && "rotate-180",
        )}
        aria-hidden
      >
        <circle cx="12" cy="12" r="10" fill="#fff" />
        <path d="M12 2a10 10 0 0 0 0 20z" fill="#000" />
        <circle
          cx="12"
          cy="12"
          r="10"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.35"
          strokeWidth="1"
        />
      </svg>
    </Button>
  );
}

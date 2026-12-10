"use client";

import { Moon02Icon, Sun03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

import { SidebarMenuButton } from "@/components/ui/sidebar";

const noSubscribe = () => () => {};

export function ThemeMenuButton() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
  const dark = mounted && resolvedTheme === "dark";
  const label = dark ? "Light theme" : "Dark theme";

  return (
    <SidebarMenuButton
      tooltip={label}
      onClick={() => setTheme(dark ? "light" : "dark")}
      className="h-9 gap-3 px-2.5 text-[0.9375rem] text-sidebar-foreground/75 [&_svg]:size-[1.125rem]"
    >
      <HugeiconsIcon icon={dark ? Sun03Icon : Moon02Icon} strokeWidth={1.75} />
      <span>{label}</span>
    </SidebarMenuButton>
  );
}

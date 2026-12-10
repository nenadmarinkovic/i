import { CheckListIcon, Home09Icon, Notification03Icon, Target02Icon } from "@hugeicons/core-free-icons";

export const NAV = [
  { href: "/", label: "Today", icon: Home09Icon },
  { href: "/focus", label: "Focus", icon: Target02Icon },
  { href: "/todo", label: "Todo", icon: CheckListIcon },
  { href: "/reminders", label: "Reminders", icon: Notification03Icon },
] as const;

export type NavHref = (typeof NAV)[number]["href"];

export type NavBadge = { value: string; live?: boolean; tone?: "signal" };

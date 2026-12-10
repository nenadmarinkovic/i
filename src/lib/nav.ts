import { CheckListIcon, Home09Icon, Target02Icon, UserGroupIcon } from "@hugeicons/core-free-icons";

export const NAV = [
  { href: "/", label: "Today", icon: Home09Icon },
  { href: "/focus", label: "Focus", icon: Target02Icon },
  { href: "/todo", label: "Todo", icon: CheckListIcon },
  { href: "/people", label: "People", icon: UserGroupIcon },
] as const;

export type NavHref = (typeof NAV)[number]["href"];

export type NavBadge = { value: string; live?: boolean };

export function navTitle(pathname: string) {
  return NAV.find((item) => item.href === pathname)?.label ?? "i";
}

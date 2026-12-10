export const NAV = [
  { href: "/", label: "Today" },
  { href: "/focus", label: "Focus" },
  { href: "/todo", label: "Todo" },
  { href: "/reminders", label: "Reminders" },
] as const;

export type NavHref = (typeof NAV)[number]["href"];

export type NavBadge = { value: string; live?: boolean; tone?: "signal" };

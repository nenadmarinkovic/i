export const NAV = [
  { href: "/", label: "Today" },
  { href: "/focus", label: "Focus" },
  { href: "/tasks", label: "Tasks" },
  { href: "/notes", label: "Notes" },
] as const;

export type NavHref = (typeof NAV)[number]["href"];

export type NavBadge = { value: string; live?: boolean; tone?: "signal" };

export const NAV = [
  { href: "/", label: "Today" },
  { href: "/focus", label: "Focus" },
  { href: "/tasks", label: "Tasks" },
  { href: "/notes", label: "Notes" },
  { href: "/bookmarks", label: "Bookmarks" },
  { href: "/mail", label: "Mail" },
  { href: "/sites", label: "Sites" },
  { href: "/server", label: "Server" },
  { href: "/usage", label: "Usage" },
] as const;

export type NavHref = (typeof NAV)[number]["href"];

export type NavBadge = { value: string; live?: boolean; tone?: "alert" };

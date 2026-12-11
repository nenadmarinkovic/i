"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { TabPill } from "@/components/motion";
import { NAV, type NavBadge, type NavHref } from "@/lib/nav";
import { cn } from "@/lib/utils";

export function NavMenu({
  badges = {},
}: {
  badges?: Partial<Record<NavHref, NavBadge>>;
}) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Sections"
      className="-mx-2 overflow-x-auto scrollbar-none sm:mx-0"
    >
      <ul className="flex items-center gap-0.5">
        {NAV.map((item) => {
          const badge = badges[item.href];
          const current = pathname === item.href;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "group/link relative isolate flex h-8 items-center gap-2 rounded-full px-3 text-sm whitespace-nowrap outline-none transition-[background-color,color,opacity] duration-200 focus-visible:ring-3 focus-visible:ring-ring/35 active:opacity-70",
                  current
                    ? "font-medium text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                {current && <TabPill id="nav-pill" />}
                <span>{item.label}</span>
                {badge && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 text-xs font-normal tabular-nums",
                      badge.tone === "signal"
                        ? "font-medium text-signal-ink"
                        : current
                          ? "text-muted-foreground"
                          : "text-faint",
                    )}
                  >
                    {badge.live && (
                      <span className="relative flex size-1.5">
                        <span className="absolute inset-0 animate-ping rounded-full bg-signal/60 motion-reduce:animate-none" />
                        <span className="relative size-1.5 rounded-full bg-signal" />
                      </span>
                    )}
                    {badge.value}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

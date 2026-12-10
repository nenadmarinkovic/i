"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { NAV, type NavBadge, type NavHref } from "@/lib/nav";
import { cn } from "@/lib/utils";

export function NavMenu({ badges = {} }: { badges?: Partial<Record<NavHref, NavBadge>> }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Sections">
      <ul className="-mx-3 flex flex-col gap-0.5">
        {NAV.map((item) => {
          const badge = badges[item.href];
          const current = pathname === item.href;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center gap-3 rounded-lg px-3 text-[0.9375rem] outline-none transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/35",
                  current
                    ? "bg-muted font-medium text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                <HugeiconsIcon icon={item.icon} size={18} strokeWidth={1.75} aria-hidden className="shrink-0" />
                <span className="flex-1">{item.label}</span>
                {badge && (
                  <span className="inline-flex items-center gap-2 text-sm font-normal text-muted-foreground tabular-nums">
                    {badge.live && <span className="size-1.5 rounded-full bg-signal" />}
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

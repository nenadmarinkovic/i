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
                  "group/link flex h-10 items-center gap-3 rounded-xl px-3 text-[0.9375rem] outline-none transition-[background-color,color] duration-150 focus-visible:ring-3 focus-visible:ring-ring/35 active:bg-muted",
                  current
                    ? "bg-muted font-medium text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                <HugeiconsIcon
                  icon={item.icon}
                  size={18}
                  strokeWidth={1.75}
                  aria-hidden
                  className={cn("shrink-0 transition-colors duration-150", current ? "text-foreground" : "text-faint group-hover/link:text-muted-foreground")}
                />
                <span className="flex-1">{item.label}</span>
                {badge && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-2 text-sm font-normal tabular-nums",
                      badge.tone === "signal" ? "font-medium text-signal" : current ? "text-muted-foreground" : "text-faint",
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

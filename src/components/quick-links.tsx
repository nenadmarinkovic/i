"use client";

import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Card } from "@/components/section";
import { LINKS } from "@/lib/links";
import { useShortcut } from "@/lib/use-shortcut";

const DIGIT = /^[0-9]$/;

export function QuickLinks() {
  useShortcut(DIGIT, (event) => {
    const link = LINKS[(Number(event.key) + 9) % 10];
    if (!link) return false;
    window.open(link.href, "_blank", "noopener,noreferrer");
  });

  return (
    <Card
      plain
      id="links-heading"
      title="Links"
      subtitle={`Keys 1–${LINKS.length >= 10 ? "0" : LINKS.length}`}
    >
      <ul className="-mx-2 grid grid-cols-2 gap-x-2">
        {LINKS.map((link, index) => (
          <li key={link.href}>
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group/link relative flex h-12 items-center gap-2.5 rounded-xl px-2 outline-none transition-colors duration-150 hover:bg-muted/60 focus-visible:bg-muted/60"
            >
              <span className="w-3 shrink-0 self-start pt-[7px] text-xs text-faint tabular-nums">
                {(index + 1) % 10}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate pr-3 text-[0.9375rem] leading-tight text-foreground">
                  {link.label}
                </span>
                <span className="truncate text-xs text-faint">
                  {host(link.href)}
                </span>
              </span>
              <HugeiconsIcon
                icon={ArrowUpRight01Icon}
                size={14}
                strokeWidth={2}
                aria-hidden
                className="absolute top-2 right-1.5 text-faint opacity-0 transition-opacity duration-150 group-hover/link:opacity-100 group-focus-visible/link:opacity-100"
              />
            </a>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function host(href: string) {
  return href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}

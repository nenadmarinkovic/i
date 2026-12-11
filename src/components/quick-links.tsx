"use client";

import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect } from "react";

import { Card } from "@/components/section";
import { LINKS } from "@/lib/links";

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

export function QuickLinks() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTyping(event.target) || document.querySelector("[role=dialog]"))
        return;
      if (!/^[0-9]$/.test(event.key)) return;
      const link = LINKS[(Number(event.key) + 9) % 10];
      if (!link) return;
      event.preventDefault();
      window.open(link.href, "_blank", "noopener,noreferrer");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <Card
      plain
      id="links-heading"
      title="Links"
      subtitle={`Keys 1–${LINKS.length >= 10 ? "0" : LINKS.length}`}
    >
      <ul className="-mx-2 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2 2xl:gap-x-2">
        {LINKS.map((link, index) => (
          <li key={link.href}>
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group/link flex h-12 items-center gap-3 rounded-lg px-2 outline-none transition-colors duration-150 hover:bg-hover focus-visible:bg-hover"
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs text-muted-foreground tabular-nums">
                {(index + 1) % 10}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[0.9375rem] leading-tight">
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
                className="shrink-0 text-faint opacity-0 transition-opacity duration-150 group-hover/link:opacity-100 group-focus-visible/link:opacity-100"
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

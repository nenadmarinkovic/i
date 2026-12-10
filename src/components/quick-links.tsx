"use client";

import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect } from "react";

import { BlockHeading } from "@/components/section";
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
      const link = LINKS[Number(event.key) - 1];
      if (!/^[1-9]$/.test(event.key) || !link) return;
      event.preventDefault();
      window.open(link.href, "_blank", "noopener,noreferrer");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <nav aria-labelledby="links-heading" className="flex min-w-0 flex-col gap-3">
      <BlockHeading
        id="links-heading"
        title="Links"
        subtitle="Opens in a new tab"
      />
      <ul className="-mx-3 grid grid-cols-2">
        {LINKS.map((link, index) => (
          <li key={link.href}>
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group/link flex h-12 items-center gap-3 rounded-lg px-3 outline-none transition-colors duration-150 hover:bg-hover focus-visible:bg-hover"
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs text-muted-foreground tabular-nums">
                {index + 1}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[0.9375rem] leading-tight">{link.label}</span>
                <span className="truncate text-xs text-faint">{link.href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</span>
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
    </nav>
  );
}

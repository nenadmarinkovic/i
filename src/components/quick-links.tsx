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
    <nav aria-labelledby="links-heading" className="flex flex-col gap-4">
      <BlockHeading
        id="links-heading"
        title="Links"
        subtitle="Opens in a new tab"
      />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {LINKS.map((link, index) => (
          <li key={link.href} className="overflow-hidden rounded-2xl bg-card">
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group/link flex h-14 items-center gap-3 px-5 sm:px-6 text-[0.9375rem] text-muted-foreground outline-none transition-colors duration-150 hover:bg-hover hover:text-foreground focus-visible:bg-hover focus-visible:text-foreground"
            >
              <span className="w-3 text-xs text-faint tabular-nums">
                {index + 1}
              </span>
              <span className="flex-1 truncate">{link.label}</span>
              <HugeiconsIcon
                icon={ArrowUpRight01Icon}
                size={14}
                strokeWidth={2}
                aria-hidden
                className="text-faint opacity-0 transition-[opacity,translate] duration-200 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5 group-hover/link:opacity-100"
              />
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

"use client";

import {
  AiChat02Icon,
  ArrowRight01Icon,
  Clock01Icon,
  Link04Icon,
  Moon02Icon,
  PlusSignIcon,
  Search01Icon,
  StopCircleIcon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import { addReminder, addTodo, startFocus, stopFocus } from "@/app/actions";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { localDay } from "@/lib/dates";
import { LINKS } from "@/lib/links";
import { cn } from "@/lib/utils";
import { parseWhen, repeatLabel, whenLabel } from "@/lib/when";

type Item = {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: IconSvgElement;
  keywords?: string;
  run: () => void | Promise<void>;
};

const PAGES = [
  { href: "/", label: "Today" },
  { href: "/focus", label: "Focus" },
  { href: "/todo", label: "Todo" },
  { href: "/reminders", label: "Reminders" },
];

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [, startTransition] = useTransition();
  const listRef = useRef<HTMLUListElement>(null);
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("i:palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("i:palette", onOpen);
    };
  }, []);

  function show(value: boolean) {
    setOpen(value);
    if (!value) {
      setQuery("");
      setActive(0);
    }
  }

  const text = query.trim();

  const items = useMemo(() => {
    const now = new Date();
    const when = text ? parseWhen(text, now) : null;
    const dynamic: Item[] = text
      ? [
          {
            id: "ask",
            group: "Ask",
            label: `Ask i: ${text}`,
            icon: AiChat02Icon,
            run: () => {
              window.dispatchEvent(new CustomEvent("i:ask", { detail: text }));
            },
          },
          {
            id: "todo",
            group: "Add",
            label: `Add todo: ${text}`,
            icon: PlusSignIcon,
            run: () => addTodo(crypto.randomUUID(), text),
          },
          {
            id: "reminder",
            group: "Add",
            label: `Add reminder: ${when?.text || text}`,
            hint: [
              whenLabel(when?.day ?? localDay(now), when?.time ?? null, localDay(now)),
              when?.repeat && repeatLabel(when.repeat, when.day ?? localDay(now)),
            ]
              .filter(Boolean)
              .join(" · "),
            icon: Clock01Icon,
            run: () =>
              addReminder(crypto.randomUUID(), when?.text || text, when?.day ?? localDay(now), when?.time ?? null, when?.repeat ?? null),
          },
        ]
      : [];

    const fixed: Item[] = [
      ...PAGES.map((page) => ({
        id: `page:${page.href}`,
        group: "Go to",
        label: page.label,
        icon: ArrowRight01Icon,
        keywords: "page open go",
        run: () => router.push(page.href),
      })),
      ...[25, 50, 120].map((minutes) => ({
        id: `focus:${minutes}`,
        group: "Focus",
        label: `Start focus, ${minutes === 120 ? "2 h" : `${minutes} min`}`,
        hint: "On your Mac",
        icon: Target02Icon,
        keywords: "focus start session pomodoro",
        run: () => startFocus(minutes),
      })),
      {
        id: "focus:stop",
        group: "Focus",
        label: "Stop focus",
        hint: "On your Mac",
        icon: StopCircleIcon,
        keywords: "focus stop end",
        run: () => stopFocus(),
      },
      ...LINKS.map((link) => ({
        id: `link:${link.href}`,
        group: "Links",
        label: link.label,
        hint: new URL(link.href).hostname,
        icon: Link04Icon,
        keywords: "link open",
        run: () => {
          window.open(link.href, "_blank", "noopener,noreferrer");
        },
      })),
      {
        id: "theme",
        group: "Settings",
        label: resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme",
        icon: Moon02Icon,
        keywords: "theme dark light mode",
        run: () => setTheme(resolvedTheme === "dark" ? "light" : "dark"),
      },
    ];

    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const matching = fixed.filter((item) => {
      const haystack = `${item.group} ${item.label} ${item.keywords ?? ""}`.toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
    const timed = Boolean(when && (when.day || when.time || when.repeat));
    const ordered = timed ? [dynamic[2], dynamic[1], dynamic[0]].filter(Boolean) : dynamic;
    return matching.length > 0 ? [...matching, ...ordered] : ordered;
  }, [text, router, resolvedTheme, setTheme]);

  const current = Math.min(active, Math.max(0, items.length - 1));

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  function choose(item: Item | undefined) {
    if (!item) return;
    show(false);
    startTransition(async () => {
      await item.run();
    });
  }

  let lastGroup = "";

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogContent className="top-[20%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-lg" showCloseButton={false}>
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <DialogDescription className="sr-only">Go to a page, add a todo or reminder, start focus, open a link or ask i.</DialogDescription>
        <div className="flex items-center gap-3 px-4">
          <HugeiconsIcon icon={Search01Icon} size={18} strokeWidth={1.75} className="shrink-0 text-faint" />
          <input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActive((current + 1) % Math.max(1, items.length));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((current - 1 + items.length) % Math.max(1, items.length));
              } else if (event.key === "Enter") {
                event.preventDefault();
                choose(items[current]);
              }
            }}
            placeholder="Type a command, a todo or a question"
            aria-label="Command"
            aria-controls="command-list"
            aria-activedescendant={items[current] ? `command-${current}` : undefined}
            role="combobox"
            aria-expanded
            className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-faint"
          />
          <Kbd className="max-sm:hidden">Esc</Kbd>
        </div>
        <ul id="command-list" ref={listRef} role="listbox" className="max-h-[min(24rem,60vh)] overflow-y-auto bg-muted/40 p-2">
          {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-faint">Type something to add or ask</li>}
          {items.map((item, index) => {
            const heading = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            return (
              <li key={item.id} role="none">
                {heading && <p className="px-3 pt-3 pb-1.5 text-xs font-medium text-faint">{heading}</p>}
                <button
                  id={`command-${index}`}
                  data-index={index}
                  type="button"
                  role="option"
                  aria-selected={index === current}
                  onMouseMove={() => index !== current && setActive(index)}
                  onClick={() => choose(item)}
                  className={cn(
                    "flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-[0.9375rem] outline-none",
                    index === current && "bg-hover",
                  )}
                >
                  <HugeiconsIcon icon={item.icon} size={16} strokeWidth={1.75} className="shrink-0 text-faint" />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.hint && <span className="shrink-0 text-sm text-faint">{item.hint}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

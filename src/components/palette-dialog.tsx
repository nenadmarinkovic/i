"use client";

import {
  ArrowDown01Icon,
  ArrowTurnBackwardIcon,
  ArrowUp01Icon,
  CommandIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import {
  addTask,
  saveNote,
  searchableLinks,
  searchableNotes,
  startFocus,
  stopFocus,
} from "@/app/actions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import {
  paletteItems,
  type PaletteActions,
  type PaletteItem,
} from "@/lib/palette-items";
import { runAction } from "@/lib/run-action";
import { cn } from "@/lib/utils";

export default function PaletteDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [notes, setNotes] = useState<Array<{ id: string; body: string }>>([]);
  const [links, setLinks] = useState<
    Array<{ title: string; url: string; category: string | null }>
  >([]);
  const [, startTransition] = useTransition();
  const listRef = useRef<HTMLUListElement>(null);
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";

  useEffect(() => {
    if (!open) return;
    let current = true;
    searchableNotes()
      .then((list) => current && setNotes(list))
      .catch(() => {});
    searchableLinks()
      .then((list) => current && setLinks(list))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [open]);

  function show(value: boolean) {
    onOpenChange(value);
    if (!value) {
      setQuery("");
      setActive(0);
    }
  }

  const actions = useMemo<PaletteActions>(
    () => ({
      ask: (text) =>
        window.dispatchEvent(new CustomEvent("i:ask", { detail: text })),
      addTask: (text, day, time, repeat, project) =>
        addTask(crypto.randomUUID(), text, day, time, repeat, 0, project),
      addNote: async (text) => {
        const id = crypto.randomUUID();
        await saveNote(id, text);
        router.push(`/notes?id=${id}`);
      },
      go: (href) => router.push(href),
      startFocus: (minutes) => startFocus(minutes),
      stopFocus: () => stopFocus(),
      openLink: (href) => {
        window.open(href, "_blank", "noopener,noreferrer");
      },
      toggleTheme: () => setTheme(dark ? "light" : "dark"),
    }),
    [router, setTheme, dark],
  );

  const items: PaletteItem[] = useMemo(
    () => paletteItems({ query, notes, links, now: new Date(), dark, actions }),
    [query, notes, links, dark, actions],
  );

  const current = Math.min(active, Math.max(0, items.length - 1));

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${current}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [current]);

  function choose(item: PaletteItem | undefined) {
    if (!item) return;
    show(false);
    startTransition(async () => {
      await runAction(async () => {
        await item.run();
      });
    });
  }

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogContent
        className="top-[18%] translate-y-0 gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-xl"
        showCloseButton={false}
      >
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <DialogDescription className="sr-only">
          Go to a page, find a note, add a task or note, start focus, open a link or ask i.
        </DialogDescription>
        <div className="flex items-center gap-3.5 px-6">
          <HugeiconsIcon
            icon={Search01Icon}
            size={20}
            strokeWidth={1.75}
            className="shrink-0 text-muted-foreground"
          />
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
                setActive(
                  (current - 1 + items.length) % Math.max(1, items.length),
                );
              } else if (event.key === "Enter") {
                event.preventDefault();
                choose(items[current]);
              }
            }}
            placeholder="Type a command, a note to find, a task or a question"
            aria-label="Command"
            aria-controls="command-list"
            aria-activedescendant={
              items[current] ? `command-${current}` : undefined
            }
            role="combobox"
            aria-expanded
            className="h-16 min-w-0 flex-1 bg-transparent text-[1.0625rem] outline-none placeholder:text-faint"
          />
          <Kbd className="max-sm:hidden">Esc</Kbd>
        </div>
        <ul
          id="command-list"
          ref={listRef}
          role="listbox"
          className="max-h-[min(26rem,60vh)] overflow-y-auto scrollbar-stable border-t px-3 pt-2 pb-3"
        >
          {items.length === 0 && (
            <li className="px-3 py-10 text-center text-sm text-faint">
              Type something to add or ask
            </li>
          )}
          {items.map((item, index) => {
            const heading =
              item.group !== items[index - 1]?.group ? item.group : null;
            return (
              <li key={item.id} role="none">
                {heading && (
                  <p className="px-3 pt-4 pb-2 text-xs font-medium text-faint">
                    {heading}
                  </p>
                )}
                <button
                  id={`command-${index}`}
                  data-index={index}
                  type="button"
                  role="option"
                  aria-selected={index === current}
                  onMouseMove={() => index !== current && setActive(index)}
                  onClick={() => choose(item)}
                  className={cn(
                    "flex h-12 w-full items-center gap-3.5 rounded-xl px-2.5 text-left text-[0.9375rem] outline-none transition-colors",
                    index === current && "bg-tint-strong",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-lg",
                      index === current
                        ? "bg-(--segment) text-foreground shadow-(--segment-shadow)"
                        : "text-muted-foreground",
                    )}
                  >
                    <HugeiconsIcon
                      icon={item.icon}
                      size={18}
                      strokeWidth={1.75}
                    />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.hint && (
                    <span className="shrink-0 text-sm text-faint">
                      {item.hint}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="hidden items-center gap-5 border-t px-6 py-3 text-xs text-muted-foreground sm:flex">
          <span className="inline-flex items-center gap-1.5">
            <Kbd>
              <HugeiconsIcon icon={ArrowUp01Icon} size={12} strokeWidth={2} />
            </Kbd>
            <Kbd>
              <HugeiconsIcon icon={ArrowDown01Icon} size={12} strokeWidth={2} />
            </Kbd>{" "}
            Move
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Kbd>
              <HugeiconsIcon
                icon={ArrowTurnBackwardIcon}
                size={12}
                strokeWidth={2}
              />
            </Kbd>{" "}
            Run
          </span>
          <span className="ml-auto inline-flex items-center gap-1.5">
            <Kbd>
              <HugeiconsIcon icon={CommandIcon} size={12} strokeWidth={2} />K
            </Kbd>{" "}
            Toggle
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

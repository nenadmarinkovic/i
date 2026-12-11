"use client";

import {
  AiChat02Icon,
  ArrowDown01Icon,
  ArrowTurnBackwardIcon,
  ArrowUp01Icon,
  CommandIcon,
  ArrowRight01Icon,
  Clock01Icon,
  Link04Icon,
  Moon02Icon,
  Note01Icon,
  PlusSignIcon,
  Search01Icon,
  StopCircleIcon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import { addTask, saveNote, searchableNotes, startFocus, stopFocus } from "@/app/actions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { localDay } from "@/lib/dates";
import { LINKS } from "@/lib/links";
import { noteParts } from "@/lib/note-text";
import { parseProject } from "@/lib/project";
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
  { href: "/tasks", label: "Tasks" },
  { href: "/notes", label: "Notes" },
  { href: "/db", label: "Database" },
];

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [notes, setNotes] = useState<Array<{ id: string; body: string }>>([]);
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

  useEffect(() => {
    if (!open) return;
    let current = true;
    searchableNotes()
      .then((list) => current && setNotes(list))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [open]);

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
    const tagged = parseProject(text);
    const when = text ? parseWhen(tagged.text, now) : null;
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
            id: "task",
            group: "Add",
            label: `Add task: ${when?.text || tagged.text}`,
            hint:
              [
                when?.day && whenLabel(when.day, when.time, localDay(now)),
                when?.day && when.repeat && repeatLabel(when.repeat, when.day),
                tagged.project && `#${tagged.project}`,
              ]
                .filter(Boolean)
                .join(" · ") || undefined,
            icon: when?.day ? Clock01Icon : PlusSignIcon,
            run: () =>
              addTask(
                crypto.randomUUID(),
                when?.text || tagged.text,
                when?.day ?? null,
                when?.time ?? null,
                when?.repeat ?? null,
                0,
                tagged.project,
              ),
          },
          {
            id: "note",
            group: "Add",
            label: `Add note: ${text}`,
            icon: Note01Icon,
            run: async () => {
              const id = crypto.randomUUID();
              await saveNote(id, text);
              router.push(`/notes?id=${id}`);
            },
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
      {
        id: "note:new",
        group: "Add",
        label: "New note",
        icon: Note01Icon,
        keywords: "note write add create",
        run: () => router.push("/notes?new"),
      },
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
        label:
          resolvedTheme === "dark"
            ? "Switch to light theme"
            : "Switch to dark theme",
        icon: Moon02Icon,
        keywords: "theme dark light mode",
        run: () => setTheme(resolvedTheme === "dark" ? "light" : "dark"),
      },
    ];

    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const matching = fixed.filter((item) => {
      const haystack =
        `${item.group} ${item.label} ${item.keywords ?? ""}`.toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
    const found: Item[] = words.length
      ? notes
          .filter((note) => {
            const body = note.body.toLowerCase();
            return words.every((word) => body.includes(word));
          })
          .slice(0, 6)
          .map((note) => {
            const parts = noteParts(note.body);
            return {
              id: `open-note:${note.id}`,
              group: "Notes",
              label: parts.title,
              hint: parts.preview.slice(0, 40) || undefined,
              icon: Note01Icon,
              run: () => router.push(`/notes?id=${note.id}`),
            };
          })
      : [];
    const timed = Boolean(when && (when.day || when.time || when.repeat));
    const ordered = timed
      ? [dynamic[1], dynamic[0], dynamic[2]].filter(Boolean)
      : dynamic;
    return [...matching, ...found, ...ordered];
  }, [text, notes, router, resolvedTheme, setTheme]);

  const current = Math.min(active, Math.max(0, items.length - 1));

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${current}"]`)
      ?.scrollIntoView({ block: "nearest" });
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
          className="max-h-[min(26rem,60vh)] overflow-y-auto bg-muted/40 px-3 pt-1 pb-3"
        >
          {items.length === 0 && (
            <li className="px-3 py-10 text-center text-sm text-faint">
              Type something to add or ask
            </li>
          )}
          {items.map((item, index) => {
            const heading = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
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
                    index === current && "bg-background dark:bg-card",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-lg",
                      index === current
                        ? "bg-muted text-foreground"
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
        <div className="hidden items-center gap-5 bg-muted/40 px-6 pt-1 pb-4 text-xs text-muted-foreground sm:flex">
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

import {
  AiMagicIcon,
  ArrowRight01Icon,
  Clock01Icon,
  Bookmark02Icon,
  Moon02Icon,
  Note01Icon,
  PlusSignIcon,
  StopCircleIcon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";

import { hostOf } from "@/lib/bookmark-parse";
import { localDay } from "@/lib/dates";
import { noteParts } from "@/lib/note-text";
import { parseProject } from "@/lib/project";
import { parseWhen, repeatLabel, whenLabel, type Repeat } from "@/lib/when";

export type PaletteItem = {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: IconSvgElement;
  keywords?: string;
  run: () => void | Promise<void>;
};

export type PaletteActions = {
  ask: (text: string) => void;
  addTask: (
    text: string,
    day: string | null,
    time: string | null,
    repeat: Repeat | null,
    project: string | null,
  ) => Promise<void>;
  addNote: (text: string) => Promise<void>;
  go: (href: string) => void;
  startFocus: (minutes: number) => Promise<void>;
  stopFocus: () => Promise<void>;
  openLink: (href: string) => void;
  toggleTheme: () => void;
};

const PAGES = [
  { href: "/", label: "Today" },
  { href: "/focus", label: "Focus" },
  { href: "/tasks", label: "Tasks" },
  { href: "/notes", label: "Notes" },
  { href: "/bookmarks", label: "Bookmarks" },
  { href: "/mail", label: "Mail" },
  { href: "/sites", label: "Sites" },
  { href: "/server", label: "Server" },
  { href: "/usage", label: "Usage" },
];

export function paletteItems({
  query,
  notes,
  bookmarks = [],
  now,
  dark,
  actions,
}: {
  query: string;
  notes: Array<{ id: string; body: string }>;
  bookmarks?: Array<{ title: string; url: string; category: string | null }>;
  now: Date;
  dark: boolean;
  actions: PaletteActions;
}): PaletteItem[] {
  const text = query.trim();
  const tagged = parseProject(text);
  const when = text ? parseWhen(tagged.text, now) : null;
  const dynamic: PaletteItem[] = text
    ? [
        {
          id: "ask",
          group: "Ask",
          label: `Ask: ${text}`,
          icon: AiMagicIcon,
          run: () => actions.ask(text),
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
            actions.addTask(
              when?.text || tagged.text,
              when?.day ?? null,
              when?.time ?? null,
              when?.repeat ?? null,
              tagged.project,
            ),
        },
        {
          id: "note",
          group: "Add",
          label: `Add note: ${text}`,
          icon: Note01Icon,
          run: () => actions.addNote(text),
        },
      ]
    : [];

  const fixed: PaletteItem[] = [
    ...PAGES.map((page) => ({
      id: `page:${page.href}`,
      group: "Go to",
      label: page.label,
      icon: ArrowRight01Icon,
      keywords: "page open go",
      run: () => actions.go(page.href),
    })),
    {
      id: "note:new",
      group: "Add",
      label: "New note",
      icon: Note01Icon,
      keywords: "note write add create",
      run: () => actions.go("/notes?new"),
    },
    ...[25, 50, 120].map((minutes) => ({
      id: `focus:${minutes}`,
      group: "Focus",
      label: `Start focus, ${minutes === 120 ? "2 h" : `${minutes} min`}`,
      hint: "On your Mac",
      icon: Target02Icon,
      keywords: "focus start session pomodoro",
      run: () => actions.startFocus(minutes),
    })),
    {
      id: "focus:stop",
      group: "Focus",
      label: "Stop focus",
      hint: "On your Mac",
      icon: StopCircleIcon,
      keywords: "focus stop end",
      run: () => actions.stopFocus(),
    },
    {
      id: "theme",
      group: "Settings",
      label: dark ? "Switch to light theme" : "Switch to dark theme",
      icon: Moon02Icon,
      keywords: "theme dark light mode",
      run: () => actions.toggleTheme(),
    },
  ];

  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = fixed.filter((item) => {
    const haystack =
      `${item.group} ${item.label} ${item.keywords ?? ""}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
  const found: PaletteItem[] = words.length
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
            run: () => actions.go(`/notes?id=${note.id}`),
          };
        })
    : [];
  const bookmarked: PaletteItem[] = words.length
    ? bookmarks
        .filter((bookmark) => {
          const haystack = `${bookmark.title} ${bookmark.url} ${bookmark.category ?? ""}`.toLowerCase();
          return words.every((word) => haystack.includes(word));
        })
        .slice(0, 6)
        .map((bookmark) => ({
          id: `bookmark:${bookmark.url}`,
          group: "Bookmarks",
          label: bookmark.title,
          hint: hostOf(bookmark.url),
          icon: Bookmark02Icon,
          run: () => actions.openLink(bookmark.url),
        }))
    : [];
  const timed = Boolean(when && (when.day || when.time || when.repeat));
  const ordered = timed
    ? [dynamic[1], dynamic[0], dynamic[2]].filter(Boolean)
    : dynamic;
  return [...matching, ...bookmarked, ...found, ...ordered];
}

"use client";

import {
  Cancel01Icon,
  Flag02Icon,
  Folder01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import type { Task } from "@/components/task-list";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PRIORITIES } from "@/lib/priority";
import { cn } from "@/lib/utils";
import { isOverdue } from "@/lib/when";

export const ALL = "__all";
export const NONE = "__none";

const PILL =
  "h-8 min-w-0 gap-1.5 rounded-full border-0 bg-transparent pr-2.5 pl-3 text-[0.8125rem] text-muted-foreground hover:bg-transparent hover:text-foreground data-[popup-open]:text-foreground dark:bg-transparent dark:hover:bg-transparent";

type Seen = Record<string, { done: boolean; order: number }>;

function remember(seen: Seen, tasks: Task[]): Seen {
  let next = Object.keys(seen).length;
  const added = Object.fromEntries(
    tasks
      .filter((t) => !(t.id in seen))
      .map((t) => [t.id, { done: t.done, order: next++ }]),
  );
  return { ...seen, ...added };
}

export function byPosition(
  a: { position: number | null },
  b: { position: number | null },
) {
  if (a.position === b.position) return 0;
  if (a.position === null) return 1;
  if (b.position === null) return -1;
  return a.position - b.position;
}

export function useSettledOrder(tasks: Task[], today: string, now: string) {
  const [seen, setSeen] = useState<Seen>(() => remember({}, tasks));
  if (tasks.some((t) => !(t.id in seen))) setSeen(remember(seen, tasks));
  const wasDone = (t: Task) => seen[t.id]?.done ?? t.done;
  const order = (t: Task) => seen[t.id]?.order ?? Number.MAX_SAFE_INTEGER;
  const late = (t: Task) =>
    wasDone(t)
      ? t.day !== null && t.day < today
      : isOverdue({ ...t, done: false }, today, now);
  const rank = (t: Task) =>
    (wasDone(t) ? 4 : 0) +
    (late(t) ? 0 : t.day === today ? 1 : t.day === null ? 2 : 3);
  const sorted = [...tasks].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      byPosition(a, b) ||
      (a.day ?? "").localeCompare(b.day ?? "") ||
      (a.time ?? "99").localeCompare(b.time ?? "99") ||
      b.priority - a.priority ||
      order(a) - order(b),
  );
  return { sorted, late };
}

export function matchesQuery(task: Task, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = `${task.text} ${task.project ?? ""}`.toLowerCase();
  return words.every((word) => haystack.includes(word.replace(/^#/, "")));
}

export function matchesProject(task: Task, project: string) {
  return (
    project === ALL ||
    (project === NONE ? task.project === null : task.project === project)
  );
}

export function matchesPriority(task: Task, priority: string) {
  return priority === ALL || String(task.priority) === priority;
}

export function SearchField({
  value,
  onChange,
  onEscape,
  autoFocus,
  shortcut,
  compact,
  onBlur,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onEscape?: () => void;
  autoFocus?: boolean;
  shortcut?: string;
  compact?: boolean;
  onBlur?: () => void;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!shortcut) return;
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key !== shortcut ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (
        target?.closest("input, textarea, [contenteditable=true]") ||
        document.querySelector("[role=dialog]")
      )
        return;
      event.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut]);

  return (
    <div className={cn("relative flex min-w-0 items-center", className)}>
      <HugeiconsIcon
        icon={Search01Icon}
        size={16}
        strokeWidth={1.75}
        className="pointer-events-none absolute left-3.5 text-faint"
      />
      <Input
        ref={input}
        type="search"
        value={value}
        autoFocus={autoFocus}
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          if (value) onChange("");
          else {
            onEscape?.();
            input.current?.blur();
          }
        }}
        placeholder="Search tasks"
        aria-label="Search tasks"
        className={cn(
          "rounded-full border-0 bg-muted pr-10 pl-10 shadow-none focus-visible:ring-2 focus-visible:ring-ring/30 dark:bg-muted [&::-webkit-search-cancel-button]:hidden",
          compact ? "h-8 text-[0.8125rem]" : "h-10 text-[0.9375rem]",
        )}
      />
      <span className="absolute right-2 flex items-center">
        {value ? (
          <button
            type="button"
            onClick={() => {
              onChange("");
              input.current?.focus();
            }}
            aria-label="Clear search"
            className="flex size-7 items-center justify-center rounded-full text-faint outline-none transition-colors hover:bg-background hover:text-foreground focus-visible:bg-background"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={14} strokeWidth={2} />
          </button>
        ) : (
          shortcut && <Kbd className="mr-1 bg-background">{shortcut}</Kbd>
        )}
      </span>
    </div>
  );
}

function Pick({
  value,
  onChange,
  label,
  icon,
  options,
  display,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  icon: typeof Folder01Icon;
  options: Array<{ value: string; label: ReactNode }>;
  display: (value: string) => string;
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => onChange((next as string) ?? ALL)}
    >
      <SelectTrigger
        size="sm"
        aria-label={label}
        className={cn(PILL, "max-w-40", value !== ALL && "text-foreground")}
      >
        <HugeiconsIcon
          icon={icon}
          size={14}
          strokeWidth={1.75}
          className={value !== ALL ? "text-foreground" : "text-faint"}
        />
        <SelectValue>{(current: string) => display(current)}</SelectValue>
      </SelectTrigger>
      <SelectContent align="end" className="w-48 bg-white dark:bg-black">
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className="hover:bg-muted focus:bg-muted"
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ProjectFilter({
  value,
  onChange,
  projects,
  none = false,
}: {
  value: string;
  onChange: (value: string) => void;
  projects: string[];
  none?: boolean;
}) {
  return (
    <Pick
      value={value}
      onChange={onChange}
      label="Project"
      icon={Folder01Icon}
      display={(current) =>
        current === ALL ? "Projects" : current === NONE ? "No project" : current
      }
      options={[
        { value: ALL, label: "All projects" },
        ...projects.map((name) => ({ value: name, label: name })),
        ...(none ? [{ value: NONE, label: "No project" }] : []),
      ]}
    />
  );
}

export function PriorityFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Pick
      value={value}
      onChange={onChange}
      label="Priority"
      icon={Flag02Icon}
      display={(current) =>
        current === ALL
          ? "Priority"
          : (PRIORITIES.find((p) => String(p.value) === current)?.label ??
            "No priority")
      }
      options={[
        { value: ALL, label: "Any priority" },
        ...PRIORITIES.map((p) => ({ value: String(p.value), label: p.label })),
        { value: "0", label: "No priority" },
      ]}
    />
  );
}

export function projectsOf(tasks: Task[]) {
  return [
    ...new Set(
      tasks.map((t) => t.project).filter((p): p is string => p !== null),
    ),
  ].sort((a, b) => a.localeCompare(b));
}

"use client";

import { ArrowDown01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { PriorityFlag } from "@/components/item-fields";
import type { Priority } from "@/lib/priority";
import { cn } from "@/lib/utils";

export function ListPage({
  title,
  summary,
  action,
  aside,
  children,
}: {
  title: string;
  summary: ReactNode;
  action: ReactNode;
  aside: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-10 sm:gap-12">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="flex flex-col gap-3">
          <h1 className="font-display text-[2.25rem] leading-none tracking-tight sm:text-[2.75rem]">
            {title}
          </h1>
          <p className="text-[0.9375rem] text-muted-foreground">{summary}</p>
        </div>
        {action}
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-8">
        <div className="flex min-w-0 flex-col gap-6">{children}</div>
        <aside className="flex flex-col gap-6">{aside}</aside>
      </div>
    </div>
  );
}

export function Group({
  label,
  count,
  tone,
  children,
}: {
  label: string;
  count?: number;
  tone?: "signal";
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl bg-card">
      <h2
        className={cn(
          "flex h-11 items-center justify-between px-5 pt-1 text-xs font-medium text-faint",
          tone === "signal" && "text-signal",
        )}
      >
        {label}
        {count !== undefined && (
          <span className="tabular-nums text-faint">{count}</span>
        )}
      </h2>
      <ul>{children}</ul>
    </section>
  );
}

export function ItemRow({
  text,
  done,
  urgent,
  aside,
  priority = 0,
  editor,
  onToggle,
  onDelete,
  onRename,
}: {
  text: string;
  done: boolean;
  urgent?: boolean;
  aside?: ReactNode;
  priority?: Priority;
  editor?: ReactNode;
  onToggle: () => void;
  onDelete: () => void;
  onRename?: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);

  function save() {
    setEditing(false);
    const next = draft.trim();
    if (next && next !== text) onRename?.(next);
    else setDraft(text);
  }

  return (
    <li className="group/row flex min-h-13 items-center gap-4 px-5 transition-colors hover:bg-hover animate-in fade-in duration-200 motion-reduce:animate-none">
      <Checkbox
        checked={done}
        onCheckedChange={onToggle}
        aria-label={
          done ? `Mark "${text}" as not done` : `Mark "${text}" as done`
        }
        className={cn(
          "size-5 rounded-full border-[1.5px] transition-[background-color,border-color,scale] duration-200 ease-out active:scale-90 [&_[data-slot=checkbox-indicator]>svg]:size-3",
          !done &&
            (urgent
              ? "border-signal/70 hover:border-signal hover:bg-signal/10"
              : "border-foreground/25 hover:border-foreground/60 hover:bg-foreground/5"),
        )}
      />

      {editing ? (
        <input
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={save}
          onKeyDown={(event) => {
            if (event.key === "Enter") save();
            if (event.key === "Escape") {
              setDraft(text);
              setEditing(false);
            }
          }}
          maxLength={300}
          aria-label="Edit text"
          className="min-w-0 flex-1 bg-transparent py-3 text-base leading-snug outline-none"
        />
      ) : (
        <span
          onClick={() => onRename && !done && setEditing(true)}
          className={cn(
            "min-w-0 flex-1 py-3 text-base leading-snug text-pretty text-foreground transition-colors duration-200",
            onRename && !done && "cursor-text",
            done && "text-faint line-through decoration-faint/60",
          )}
        >
          {text}
          {!done && priority > 0 && <PriorityFlag value={priority} className="ml-2 inline-block -translate-y-px align-middle" />}
        </span>
      )}

      {aside && (
        <span
          className={cn(
            "shrink-0 text-sm tabular-nums",
            done
              ? "text-faint"
              : urgent
                ? "font-medium text-signal"
                : "text-muted-foreground",
          )}
        >
          {aside}
        </span>
      )}

      <div className="-mr-2 flex shrink-0 items-center">
      {!done && editor}
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onDelete}
        aria-label={`Delete "${text}"`}
        className=" text-faint hover:text-foreground opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 max-sm:opacity-60"
      >
        <HugeiconsIcon icon={Cancel01Icon} size={14} />
      </Button>
      </div>
    </li>
  );
}

export function DoneGroup({
  count,
  children,
}: {
  count: number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="overflow-hidden rounded-2xl bg-card">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn(
          "flex h-11 w-full items-center justify-between px-5 text-xs font-medium text-faint outline-none transition-colors hover:text-foreground focus-visible:text-foreground",
        )}
      >
        Done today
        <span className="inline-flex items-center gap-2 text-faint tabular-nums">
          {count}
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            size={14}
            strokeWidth={2}
            className={cn(
              "transition-transform duration-200",
              open && "rotate-180",
            )}
          />
        </span>
      </button>
      {open && <ul>{children}</ul>}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl bg-card px-5 py-10 text-center text-[0.9375rem] text-muted-foreground">
      {children}
    </p>
  );
}

export function Panel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-card p-5">
      <h2 className="eyebrow">{title}</h2>
      {children}
    </section>
  );
}

export function Numbers({
  items,
}: {
  items: Array<{ label: string; value: number; tone?: "signal" }>;
}) {
  return (
    <dl
      className="grid gap-3"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((item) => (
        <div key={item.label} className="flex flex-col gap-2 rounded-2xl bg-card p-4">
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd
            className={cn(
              "figure text-[1.75rem]",
              item.tone === "signal" && item.value > 0 && "text-signal",
            )}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Keys({ items }: { items: Array<[string, string]> }) {
  return (
    <ul className="flex flex-col gap-2.5 text-sm">
      {items.map(([key, label]) => (
        <li key={key} className="flex items-center justify-between gap-4">
          <span className="text-muted-foreground">{label}</span>
          <code className="rounded-sm bg-muted px-1.5 py-0.5 font-sans text-xs text-foreground">
            {key}
          </code>
        </li>
      ))}
    </ul>
  );
}

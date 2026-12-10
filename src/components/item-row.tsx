"use client";

import { ArrowDown01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { useState, type ReactNode } from "react";

import { ConfirmDelete } from "@/components/confirm-delete";
import { PriorityFlag } from "@/components/item-fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Empty as EmptyState,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Kbd } from "@/components/ui/kbd";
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
    <div className="flex flex-col gap-12 sm:gap-14">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
        <div className="flex flex-col gap-3">
          <h1 className="font-display text-[2.25rem] leading-none tracking-tight sm:text-[2.75rem]">
            {title}
          </h1>
          <p className="text-[0.9375rem] text-muted-foreground">{summary}</p>
        </div>
        {action}
      </header>
      <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
        <div className="-mx-4 flex min-w-0 flex-col gap-2">
          {children}
        </div>
        <aside className="flex flex-col gap-10">{aside}</aside>
      </div>
    </div>
  );
}

export function Group({
  id,
  label,
  icon,
  count,
  tone,
  children,
}: {
  id?: string;
  label: string;
  icon: IconSvgElement;
  count?: number;
  tone?: "signal";
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-1 py-2">
      <h2
        className={cn(
          "flex h-10 items-center gap-2.5 px-4 text-sm font-medium text-muted-foreground",
          tone === "signal" && "text-signal",
        )}
      >
        <HugeiconsIcon
          icon={icon}
          size={17}
          strokeWidth={1.75}
          className="shrink-0"
        />
        {label}
        {count !== undefined && (
          <span className="font-normal text-faint tabular-nums">{count}</span>
        )}
      </h2>
      <ul className="flex flex-col">{children}</ul>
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
    <li className="group/row relative flex min-h-13 items-center gap-3.5 rounded-xl px-4 transition-colors hover:bg-muted/60 animate-in fade-in duration-200 motion-reduce:animate-none">
      <Checkbox
        checked={done}
        onCheckedChange={onToggle}
        aria-label={
          done ? `Mark "${text}" as not done` : `Mark "${text}" as done`
        }
        className={cn(
          "size-5 cursor-pointer rounded-full border-[1.5px] transition-[background-color,border-color,scale] duration-200 ease-out active:scale-90 [&_[data-slot=checkbox-indicator]>svg]:size-3",
          !done &&
            (urgent
              ? "border-signal/70 hover:border-signal hover:bg-signal/10"
              : "border-foreground/25 hover:border-foreground/60 hover:bg-foreground/5"),
        )}
      />

      <div className="flex min-w-0 flex-1 flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:gap-4">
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
            className="min-w-0 flex-1 bg-transparent text-[0.9375rem] leading-snug outline-none"
          />
        ) : (
          <span
            onClick={() => onRename && !done && setEditing(true)}
            className={cn(
              "min-w-0 flex-1 text-[0.9375rem] leading-snug text-pretty text-foreground transition-colors duration-200",
              onRename && !done && "cursor-text",
              done && "text-faint line-through decoration-faint/60",
            )}
          >
            {text}
            {!done && priority > 0 && (
              <PriorityFlag
                value={priority}
                className="ml-2 inline-block -translate-y-px align-middle"
              />
            )}
          </span>
        )}

        {aside && (
          <span
            className={cn(
              "flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem] tabular-nums sm:text-sm",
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
      </div>

      <div className="-mr-2 flex shrink-0 items-center">
        {!done && editor ? (
          editor
        ) : (
          <ConfirmDelete
            title={`Delete “${text}”?`}
            description="This task will be gone for good."
            onConfirm={onDelete}
            trigger={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Delete "${text}"`}
                className="rounded-full text-faint hover:text-foreground max-sm:opacity-60"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={15} />
              </Button>
            }
          />
        )}
      </div>
    </li>
  );
}

export function When({
  icon,
  children,
}: {
  icon: IconSvgElement;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <HugeiconsIcon
        icon={icon}
        size={14}
        strokeWidth={1.75}
        className="shrink-0 opacity-70"
      />
      {children}
    </span>
  );
}

export function DoneGroup({
  icon,
  count,
  children,
}: {
  icon: IconSvgElement;
  count: number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="flex flex-col gap-1 py-2"
    >
      <CollapsibleTrigger className="flex h-10 w-full items-center gap-2.5 rounded-xl px-4 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:text-foreground">
        <HugeiconsIcon
          icon={icon}
          size={17}
          strokeWidth={1.75}
          className="shrink-0"
        />
        Done today
        <span className="font-normal text-faint tabular-nums">{count}</span>
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          size={15}
          strokeWidth={2}
          className={cn(
            "ml-auto text-faint transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="flex flex-col">{children}</ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function Empty({
  icon,
  title,
  children,
}: {
  icon: IconSvgElement;
  title: string;
  children: ReactNode;
}) {
  return (
    <EmptyState className="py-16">
      <EmptyHeader>
        <EmptyMedia variant="icon" className="size-12 rounded-2xl">
          <HugeiconsIcon icon={icon} size={22} strokeWidth={1.75} />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
    </EmptyState>
  );
}

export function Panel({
  title,
  icon,
  children,
}: {
  title: string;
  icon: IconSvgElement;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-5">
      <h2 className="flex items-center gap-2.5 text-[0.9375rem] font-medium">
        <HugeiconsIcon
          icon={icon}
          size={18}
          strokeWidth={1.75}
          className="shrink-0 text-muted-foreground"
        />
        {title}
      </h2>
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
      className="grid gap-4"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((item) => (
        <div key={item.label} className="flex flex-col gap-1.5">
          <dt className="text-sm text-muted-foreground">{item.label}</dt>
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
    <ul className="flex flex-col gap-3 text-sm">
      {items.map(([key, label]) => (
        <li key={key} className="flex items-center justify-between gap-4">
          <span className="text-muted-foreground">{label}</span>
          <Kbd>{key}</Kbd>
        </li>
      ))}
    </ul>
  );
}

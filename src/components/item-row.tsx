"use client";

import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState, type ReactNode, type Ref } from "react";

import { ConfirmDelete } from "@/components/confirm-delete";
import {
  Grip,
  DropTarget,
  SortableList,
  useSortableItem,
  useSorting,
} from "@/components/sortable";
import { PRESS, SPRING } from "@/components/motion";
import { PriorityFlag } from "@/components/item-fields";
import { PageHeader } from "@/components/page-header";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { CelebrationBurst } from "@/components/celebration-burst";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Empty as EmptyState,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Kbd } from "@/components/ui/kbd";
import type { Priority } from "@/lib/priority";
import { TONE_INK, type Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";

export function ListPage({
  title,
  summary,
  action,
  aside,
  side = "right",
  bare = false,
  card = false,
  bar,
  extra,
  asideOnlyWide = false,
  children,
}: {
  title: string;
  summary: ReactNode;
  action: ReactNode;
  aside?: ReactNode;
  bar?: ReactNode;
  extra?: ReactNode;
  asideOnlyWide?: boolean;
  side?: "left" | "right";
  bare?: boolean;
  card?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-12 sm:gap-14">
      <div className="flex flex-col gap-8">
        <PageHeader title={title} summary={summary} action={action} />
        {bar}
      </div>
      <div
        className={cn(
          "grid grid-cols-1 items-start gap-10 xl:gap-12",
          aside ? (side === "left" ? "lg:grid-cols-[19rem_minmax(0,1fr)]" : "lg:grid-cols-[minmax(0,1fr)_20rem]") : null,
        )}
      >
        <div className={cn("flex min-w-0 flex-col", card ? "surface-soft p-2 sm:p-3" : "-mx-4", bare ? "gap-12" : "gap-2")}>{children}</div>
        {aside && (
          <aside
            className={cn(
              "flex min-w-0 flex-col gap-4",
              asideOnlyWide
                ? "max-lg:hidden"
                : extra && "md:max-lg:grid md:max-lg:grid-cols-2 md:max-lg:items-start",
              side === "left" && "lg:order-first",
            )}
          >
            <div className="surface-soft flex flex-col gap-9 p-5 sm:p-6">{aside}</div>
            {extra && <div className="surface-soft flex flex-col gap-9 p-5 sm:p-6">{extra}</div>}
          </aside>
        )}
      </div>
    </div>
  );
}

export function Group({
  id,
  value,
  label,
  icon,
  count,
  tone,
  sortable,
  dropId,
  highlight = false,
  children,
}: {
  id?: string;
  value: string;
  label: string;
  icon: IconSvgElement;
  count?: ReactNode;
  tone?: "alert";
  sortable?: { ids: string[]; onReorder: (ids: string[]) => void };
  dropId?: string;
  highlight?: boolean;
  children: ReactNode;
}) {
  const trigger = (over: boolean) => (
    <AccordionTrigger
      className={cn(
        "h-10 items-center gap-3.5 rounded-xl border-0 py-0 pr-4 pl-2 text-muted-foreground transition-colors duration-200 hover:bg-tint hover:no-underline",
        tone === "alert" && "text-alert-ink",
        over && "bg-tint-strong text-foreground",
      )}
    >
      <span aria-hidden className="-mr-1 w-4 shrink-0" />
      <span className="flex w-5 shrink-0 justify-center">
        <HugeiconsIcon icon={icon} size={17} strokeWidth={1.75} />
      </span>
      <span className="flex items-baseline gap-2.5">
        {label}
        {count !== undefined && (
          <span className="font-normal tabular-nums">{count}</span>
        )}
      </span>
    </AccordionTrigger>
  );
  const list = (
    <ul className="relative flex flex-col">
      <AnimatePresence mode="popLayout" initial={false}>
        {children}
      </AnimatePresence>
    </ul>
  );
  return (
    <AccordionItem
      id={id}
      value={value}
      className="flex scroll-mt-24 flex-col py-1 not-last:border-b-0"
    >
      {dropId ? (
        <DropTarget id={dropId}>{(over) => trigger(over || highlight)}</DropTarget>
      ) : (
        trigger(false)
      )}
      <AccordionContent className="pt-1 pb-1 [&_a]:no-underline">
        {sortable ? (
          <SortableList ids={sortable.ids} onReorder={sortable.onReorder}>
            {list}
          </SortableList>
        ) : (
          list
        )}
      </AccordionContent>
    </AccordionItem>
  );
}

type Drag = ReturnType<typeof useSortableItem>;

function SortableItemRow({ sortId, ...props }: RowProps & { sortId: string }) {
  const drag = useSortableItem(sortId);
  return <ItemRowView {...props} drag={drag} />;
}

export function DragGhost({ text, urgent = false }: { text: string; urgent?: boolean }) {
  return (
    <div className="flex min-h-13 cursor-grabbing items-center gap-3.5 rounded-xl bg-(--segment-on) pr-4 pl-2 shadow-[0_12px_32px_-8px_rgb(0_0_0/0.22),0_0_0_1px_var(--field-ring)]">
      <span className="-mr-1 flex w-4 shrink-0 justify-center text-muted-foreground">
        <Grip className="size-3.5" />
      </span>
      <span className="flex w-5 shrink-0 justify-center">
        <span
          className={cn(
            "size-4.5 rounded-full border-[1.5px]",
            urgent ? "border-alert/70" : "border-foreground/30",
          )}
        />
      </span>
      <span className="min-w-0 flex-1 truncate py-3.5 text-[0.9375rem] leading-snug font-medium">
        {text}
      </span>
    </div>
  );
}

export function ItemRow({ sortId, ...props }: RowProps & { sortId?: string }) {
  return sortId ? (
    <SortableItemRow {...props} sortId={sortId} />
  ) : (
    <ItemRowView {...props} />
  );
}

type RowProps = {
  ref?: Ref<HTMLLIElement>;
  text: string;
  done: boolean;
  urgent?: boolean;
  aside?: ReactNode;
  priority?: Priority;
  editor?: ReactNode;
  onToggle: () => void;
  onDelete: () => void;
  onRename?: (text: string) => void;
  selected?: boolean;
  onSelect?: () => void;
};

function ItemRowView({
  ref,
  drag,
  text,
  done,
  urgent,
  aside,
  priority = 0,
  editor,
  onToggle,
  onDelete,
  onRename,
  selected = false,
  onSelect,
}: RowProps & { drag?: Drag }) {
  const sorting = useSorting();
  const selecting = onSelect !== undefined;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  const [pop, setPop] = useState(false);
  const [burst, setBurst] = useState(0);
  const renamable = !selecting && onRename !== undefined && !done;

  function edit() {
    if (!renamable) return;
    setDraft(text);
    setEditing(true);
  }

  function save() {
    setEditing(false);
    const next = draft.trim();
    if (next && next !== text) onRename?.(next);
    else setDraft(text);
  }

  return (
    <li
      ref={(node) => {
        drag?.setNode(node);
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      }}
      style={drag?.style}
      {...drag?.pointer}
      className={cn("rounded-xl", drag && "cursor-grab active:cursor-grabbing")}
    >
      <motion.div
        layout={sorting.active || sorting.dropped() ? false : "position"}
        initial={sorting.active || sorting.dropped() ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={
          sorting.active || sorting.dropped()
            ? { opacity: 0, transition: { duration: 0 } }
            : { opacity: 0, scale: 0.98, transition: { duration: 0.15 } }
        }
        transition={SPRING}
        onClick={selecting ? onSelect : undefined}
        className={cn(
          "group/row relative flex min-h-13 items-center gap-3.5 rounded-xl pr-4 pl-2 transition-colors hover:bg-tint",
          selecting && "cursor-pointer select-none",
          selected && "bg-tint-strong hover:bg-tint-strong",
          drag?.dragging &&
            (sorting.overlay
              ? "bg-tint opacity-40"
              : "bg-(--segment-on) shadow-[0_8px_24px_-6px_rgb(0_0_0/0.18),0_0_0_1px_var(--field-ring)] hover:bg-(--segment-on)"),
        )}
      >
        {drag ? (
          <span
            {...drag.handle}
            aria-label={`Move "${text}"`}
            className="-mr-1 flex w-4 shrink-0 cursor-grab items-center justify-center self-stretch rounded-md text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35 active:cursor-grabbing"
          >
            <Grip className="size-3.5" />
          </span>
        ) : (
          <span aria-hidden className="-mr-1 w-4 shrink-0 self-stretch" />
        )}
        <motion.span
          className="relative flex w-5 shrink-0 justify-center"
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.82 }}
          transition={PRESS}
          onClick={selecting ? (event) => event.stopPropagation() : undefined}
        >
          {selecting ? (
            <Checkbox
              checked={selected}
              onCheckedChange={onSelect}
              aria-label={selected ? `Unselect "${text}"` : `Select "${text}"`}
              className="size-4.5 cursor-pointer rounded-[5px] border-[1.5px] border-foreground/30 transition-[background-color,border-color] duration-200 ease-out hover:border-foreground/60 [&_[data-slot=checkbox-indicator]>svg]:size-3"
            />
          ) : (
            <Checkbox
              checked={done}
              onCheckedChange={() => {
                setPop(true);
                if (!done) setBurst((n) => n + 1);
                onToggle();
              }}
              onAnimationEnd={() => setPop(false)}
              aria-label={
                done ? `Mark "${text}" as not done` : `Mark "${text}" as done`
              }
              className={cn(
                "size-4.5 cursor-pointer rounded-full border-[1.5px] transition-[background-color,border-color] duration-200 ease-out data-checked:border-positive data-checked:bg-positive data-checked:text-on-tone dark:data-checked:bg-positive [&_[data-slot=checkbox-indicator]>svg]:size-3",
                pop && "task-pop",
                !done &&
                  (urgent
                    ? "border-alert/70 hover:border-alert hover:bg-alert/10"
                    : "border-foreground/30 hover:border-foreground/60 hover:bg-tint"),
              )}
            />
          )}
          {burst > 0 && <CelebrationBurst key={burst} className="top-1/2 left-1/2" />}
        </motion.span>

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
              className="min-w-0 flex-1 bg-transparent text-[0.9375rem] leading-snug font-medium outline-none"
            />
          ) : (
            <span
              onClick={edit}
              onKeyDown={
                renamable
                  ? (event) => {
                      if (event.key !== "Enter" && event.key !== "F2") return;
                      event.preventDefault();
                      edit();
                    }
                  : undefined
              }
              role={renamable ? "button" : undefined}
              tabIndex={renamable ? 0 : undefined}
              aria-label={renamable ? `Rename "${text}"` : undefined}
              className={cn(
                "min-w-0 flex-1 rounded-md text-[0.9375rem] leading-snug font-medium text-pretty text-foreground outline-none transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-ring/35",
                renamable && "cursor-text",
                done && "text-faint",
              )}
            >
              <span className="task-strike" data-done={done || undefined}>
                {text}
              </span>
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
                "flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem] tabular-nums transition-colors duration-300 sm:text-sm",
                done
                  ? "text-faint"
                  : urgent
                    ? "font-medium text-alert-ink"
                    : "text-muted-foreground",
              )}
            >
              {aside}
            </span>
          )}
        </div>

        <div
          className={cn(
            "-mr-2 flex shrink-0 items-center",
            selecting && "invisible",
          )}
        >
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
      </motion.div>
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
  tone,
  children,
}: {
  title: string;
  icon: IconSvgElement;
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-5">
      <h2 className="flex items-center gap-2.5 text-[0.9375rem] font-medium">
        <HugeiconsIcon
          icon={icon}
          size={18}
          strokeWidth={1.75}
          className={cn("shrink-0", tone ? TONE_INK[tone] : "text-muted-foreground")}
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
  items: Array<{ label: string; value: number; tone?: "alert" | "live" }>;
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
              item.tone === "alert" && item.value > 0 && "text-alert-ink",
              item.tone === "live" && item.value > 0 && "text-live-ink",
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
          <Kbd className="h-5.5 min-w-5.5 bg-field px-1.5 font-normal text-muted-foreground shadow-[inset_0_0_0_1px_var(--field-ring),0_1px_0_var(--field-ring)]">{key}</Kbd>
        </li>
      ))}
    </ul>
  );
}

"use client";

import {
  ArrowRight01Icon,
  PlusSignIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import {
  NoteDialog,
  SortableSticky,
  useNotes,
  type Note,
} from "@/components/note-board";
import { TabPill } from "@/components/motion";
import { QuickAdd } from "@/components/quick-add";
import { SortableList } from "@/components/sortable";
import { HEADING, SUBTITLE } from "@/components/section";
import { useTaskRows, type Task } from "@/components/task-list";
import {
  ALL,
  matchesProject,
  matchesQuery,
  ProjectFilter,
  projectsOf,
  SearchField,
  useSettledOrder,
} from "@/components/task-filters";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { isOverdue } from "@/lib/when";
import { noteTime } from "@/lib/note-text";

const NOTES = 8;

function Block({
  id,
  href,
  title,
  subtitle,
  add,
  more,
  noun,
  children,
}: {
  id: string;
  href: string;
  title: string;
  subtitle: ReactNode;
  add: ReactNode;
  more: number;
  noun: [string, string];
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex h-full min-w-0 flex-col gap-5"
    >
      <div className="flex min-h-8 items-center justify-between gap-6">
        <div className="flex min-w-0 items-baseline gap-3">
          <h2 id={id} className={HEADING}>
            <Link
              href={href}
              className="group/title inline-flex items-center gap-1 outline-none hover:text-muted-foreground focus-visible:underline"
            >
              {title}
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                size={14}
                strokeWidth={2}
                className="text-faint"
              />
            </Link>
          </h2>
          <div className={`${SUBTITLE} min-w-0`}>{subtitle}</div>
        </div>
        {add}
      </div>
      {children}
      <div className="mt-auto flex h-5 items-center">
        {more > 0 && (
          <Link
            href={href}
            className="text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground"
          >
            {more} more {more === 1 ? noun[0] : noun[1]}
          </Link>
        )}
      </div>
    </section>
  );
}

type View = "all" | "today" | "later" | "anytime" | "done";

const VIEWS: Array<{ value: View; label: string }> = [
  { value: "all", label: "All" },
  { value: "today", label: "Today" },
  { value: "later", label: "Later" },
  { value: "anytime", label: "Anytime" },
  { value: "done", label: "Done" },
];

export function TodayTasks({
  items,
  limit,
  today,
  tomorrow,
  now,
  projects,
}: {
  items: Task[];
  limit: number;
  today: string;
  tomorrow: string;
  now: string;
  projects: string[];
}) {
  const { tasks, row, reorder } = useTaskRows(
    items,
    today,
    tomorrow,
    now,
    projects,
  );
  const [view, setView] = useState<View>("all");
  const [project, setProject] = useState(ALL);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey)
        return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (
        target?.closest("input, textarea, [contenteditable=true]") ||
        document.querySelector("[role=dialog]")
      )
        return;
      event.preventDefault();
      setSearching(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { sorted, late } = useSettledOrder(tasks, today, now);
  const open = sorted.filter((t) => !t.done);
  const doneCount = sorted.length - open.length;
  const scoped = sorted.filter(
    (t) => matchesProject(t, project) && matchesQuery(t, query),
  );
  const inView = (t: Task, v: View) =>
    v === "done"
      ? t.done
      : v === "all" ||
        (v === "today"
          ? t.day !== null && t.day <= today
          : v === "later"
            ? t.day !== null && t.day > today
            : t.day === null);
  const count = (v: View) =>
    scoped.filter((t) => inView(t, v) && (v === "done" || !t.done)).length;
  const overdue = open.filter((t) => isOverdue(t, today, now)).length;
  const dueToday = open.filter((t) => t.day !== null && t.day <= today).length;
  const shown = scoped.filter((t) => inView(t, view));
  const visible = shown.slice(0, limit);
  const bucket = new Map(
    visible.map((t) => [
      t.id,
      late(t) ? 0 : t.day === today ? 1 : t.day === null ? 2 : 3,
    ]),
  );
  const movable = visible.filter((t) => !t.done).map((t) => t.id);
  const used = projectsOf(sorted);
  const close = () => {
    setQuery("");
    setSearching(false);
  };

  return (
    <Block
      id="tasks-heading"
      href="/tasks"
      title="Tasks"
      subtitle={
        open.length === 0 ? (
          doneCount > 0 ? (
            `All done · ${doneCount} today`
          ) : (
            "Nothing open"
          )
        ) : (
          <span>
            {dueToday > 0 && `${dueToday} today · `}
            {open.length} open
            {doneCount > 0 && ` · ${doneCount} done`}
          </span>
        )
      }
      add={<QuickAdd compact projects={projects} />}
      more={shown.length - limit}
      noun={["task", "tasks"]}
    >
      <div className="flex flex-1 flex-col gap-3">
        <div className="flex h-8 items-center justify-between gap-2">
          {searching ? (
            <SearchField
              value={query}
              onChange={setQuery}
              onEscape={close}
              onBlur={() => query.trim() === "" && close()}
              autoFocus
              compact
              className="flex-1 animate-in fade-in slide-in-from-left-2 duration-200 motion-reduce:animate-none"
            />
          ) : (
            <div className="flex min-w-0 items-center gap-1 animate-in fade-in duration-200 motion-reduce:animate-none">
              <ToggleGroup
                value={[view]}
                onValueChange={(next) =>
                  next.length && setView(next[next.length - 1] as View)
                }
                spacing={1}
                aria-label="Show tasks"
                className="rounded-full p-0.5"
              >
                {VIEWS.map((v) => (
                  <ToggleGroupItem
                    key={v.value}
                    value={v.value}
                    className="relative isolate h-7 gap-1.5 rounded-full px-2.5 text-[0.8125rem] font-normal text-muted-foreground hover:bg-transparent hover:text-foreground aria-pressed:bg-transparent aria-pressed:text-foreground"
                  >
                    {view === v.value && <TabPill id="today-tab" />}
                    {v.label}
                    <span
                      className={cn(
                        "tabular-nums",
                        v.value === "today" && overdue > 0
                          ? "text-signal"
                          : "text-faint",
                      )}
                    >
                      {count(v.value)}
                    </span>
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setSearching(true)}
                aria-label="Search tasks"
                title="Search ( / )"
                className="size-8 rounded-full text-muted-foreground hover:text-foreground"
              >
                <HugeiconsIcon
                  icon={Search01Icon}
                  size={16}
                  strokeWidth={1.75}
                />
              </Button>
            </div>
          )}
          {used.length > 0 && (
            <ProjectFilter
              value={project}
              onChange={setProject}
              projects={used}
            />
          )}
        </div>
        {shown.length === 0 ? (
          <p className="m-auto px-4 py-8 text-[0.9375rem] text-faint">
            {tasks.length === 0
              ? "Nothing to do. Press N to add something."
              : query.trim()
                ? `No tasks match “${query.trim()}”.`
                : view === "done"
                  ? "Nothing done yet today."
                  : "Nothing here."}
          </p>
        ) : (
          <SortableList
            ids={movable}
            onReorder={reorder}
            canDrop={(a, b) => bucket.get(a) === bucket.get(b)}
          >
            <ul className="relative -mx-4 flex flex-col">
              <AnimatePresence mode="popLayout" initial={false}>
                {visible.map((task) =>
                  row(task, undefined, true, project === ALL, !task.done),
                )}
              </AnimatePresence>
            </ul>
          </SortableList>
        )}
      </div>
    </Block>
  );
}

export function TodayNotes({
  items,
  total,
  now,
}: {
  items: Note[];
  total: number;
  now: number;
}) {
  const notes = useNotes(items, { refreshOnClose: true });
  const shown = notes.list.slice(0, NOTES);
  const more = total - items.length + notes.list.length - shown.length;
  return (
    <Block
      id="notes-heading"
      href="/notes"
      title="Notes"
      subtitle={
        shown.length > 0
          ? `Last edited ${noteTime(shown[0].updatedAt, now)}`
          : "Nothing written yet"
      }
      add={
        <button
          type="button"
          onClick={() => notes.create()}
          aria-label="New note"
          className="-mr-2 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35"
        >
          <HugeiconsIcon
            icon={PlusSignIcon}
            strokeWidth={2}
            className="size-4"
          />
          Add
        </button>
      }
      more={more}
      noun={["note", "notes"]}
    >
      {shown.length === 0 ? (
        <button
          type="button"
          onClick={() => notes.create()}
          className="flex flex-1 items-center justify-center rounded-2xl bg-muted/60 p-8 text-sm text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground"
        >
          Jot down anything. It saves as you type.
        </button>
      ) : (
        <SortableList
          ids={shown.map((note) => note.id)}
          onReorder={notes.reorder}
          grid
        >
          <ul className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            {shown.map((note) => (
              <SortableSticky
                key={note.id}
                note={note}
                now={now}
                size="small"
                shared={note.id !== notes.fresh}
                open={notes.current?.id === note.id}
                onOpen={() => notes.open(note.id)}
              />
            ))}
          </ul>
        </SortableList>
      )}
      <NoteDialog
        note={notes.current}
        isDraft={notes.isDraft}
        saving={notes.saving}
        now={now}
        onChange={notes.update}
        onClose={notes.close}
        onDelete={notes.remove}
      />
    </Block>
  );
}

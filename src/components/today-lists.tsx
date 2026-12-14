"use client";

import {
  ArrowRight01Icon,
  PlusSignIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { SortableSticky } from "@/components/note-board";
import { NoteDialog } from "@/components/note-dialog";
import { QuickAdd } from "@/components/quick-add";
import { SortableList } from "@/components/sortable";
import { SECTION_TITLE, SUBTITLE } from "@/components/section";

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
import { useNotes, type Note } from "@/components/use-notes";
import { useTaskRows, type Task } from "@/components/use-task-rows";
import { ViewTabs } from "@/components/view-tabs";
import { noteTime } from "@/lib/note-text";
import { useNow } from "@/lib/use-now";
import { useShortcut } from "@/lib/use-shortcut";
import { cn } from "@/lib/utils";
import { isOverdue } from "@/lib/when";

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
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <div className="flex min-h-9 items-center justify-between gap-6">
        <div className="flex min-w-0 items-baseline gap-3">
          <h2
            id={id}
            className={SECTION_TITLE}
          >
            <Link
              href={href}
              className="group/title inline-flex items-center gap-1 rounded-md outline-none transition-opacity duration-200 hover:opacity-70 focus-visible:ring-3 focus-visible:ring-ring/35 active:opacity-50"
            >
              {title}
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                size={18}
                strokeWidth={2.25}
                className="translate-y-px text-faint transition-transform duration-200 group-hover/title:translate-x-0.5"
              />
            </Link>
          </h2>
          <div className={`${SUBTITLE} min-w-0`}>{subtitle}</div>
        </div>
        {add}
      </div>
      {children}
      {more > 0 && (
        <Link
          href={href}
          className="group/more inline-flex items-center gap-1 self-start text-sm text-muted-foreground outline-none transition-colors duration-200 hover:text-foreground focus-visible:text-foreground"
        >
          {more} more {more === 1 ? noun[0] : noun[1]}
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            size={14}
            strokeWidth={2}
            className="transition-transform duration-200 group-hover/more:translate-x-0.5"
          />
        </Link>
      )}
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
  now,
  projects,
}: {
  items: Task[];
  limit: number;
  today: string;
  now: string;
  projects: string[];
}) {
  const { tasks, row, reorder } = useTaskRows(items, today, now, projects);
  const [view, setView] = useState<View>("all");
  const [project, setProject] = useState(ALL);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");

  useShortcut("/", () => setSearching(true), !searching);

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
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-2 gap-y-2">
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
            <div className="flex min-w-0 max-w-full items-center gap-1 animate-in fade-in duration-200 motion-reduce:animate-none">
              <div className="-my-1 min-w-0 overflow-x-auto py-1 scrollbar-none">
                <ViewTabs
                  id="today-tab"
                  label="Show tasks"
                  value={view}
                  onChange={setView}
                  dense
                  tabs={VIEWS.map((v) => ({
                    ...v,
                    extra: (
                      <span
                        className={cn(
                          "tabular-nums",
                          v.value === "today" && overdue > 0
                            ? "text-alert-ink"
                            : "text-faint",
                        )}
                      >
                        {count(v.value)}
                      </span>
                    ),
                  }))}
                />
              </div>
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
          <p className="py-6 text-[0.9375rem] text-faint">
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
  now: initialNow,
}: {
  items: Note[];
  total: number;
  now: number;
}) {
  const now = useNow(60_000) ?? initialNow;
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
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-tint pr-3.5 pl-3 text-[0.8125rem] font-medium text-foreground outline-none transition-[background-color,scale] duration-200 hover:bg-tint-strong focus-visible:ring-3 focus-visible:ring-ring/35 active:scale-[0.96]"
        >
          <HugeiconsIcon
            icon={PlusSignIcon}
            strokeWidth={2.25}
            className="size-3.5 text-live-ink"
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
          className="flex min-h-32 items-center justify-center rounded-2xl bg-tint p-8 text-sm text-muted-foreground outline-none transition-colors hover:bg-tint-strong hover:text-foreground"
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
        status={notes.status}
        onRetry={notes.retry}
        now={now}
        onChange={notes.update}
        onClose={notes.close}
        onDelete={notes.remove}
      />
    </Block>
  );
}

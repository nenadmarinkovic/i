"use client";

import { ArrowRight01Icon, Folder01Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { NoteDialog, Sticky, useNotes, type Note } from "@/components/note-board";
import { QuickAdd } from "@/components/quick-add";
import { HEADING, SUBTITLE } from "@/components/section";
import { useTaskRows, type Task } from "@/components/task-list";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { isOverdue } from "@/lib/when";
import { noteTime } from "@/lib/note-text";

const NOTES = 4;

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
    <section aria-labelledby={id} className="flex h-full min-w-0 flex-col gap-5">
      <div className="flex min-h-8 items-center justify-between gap-6">
        <div className="flex min-w-0 items-baseline gap-3">
          <h2 id={id} className={HEADING}>
            <Link
              href={href}
              className="group/title inline-flex items-center gap-1 outline-none hover:text-muted-foreground focus-visible:underline"
            >
              {title}
              <HugeiconsIcon icon={ArrowRight01Icon} size={14} strokeWidth={2} className="text-faint" />
            </Link>
          </h2>
          <div className={`${SUBTITLE} min-w-0`}>{subtitle}</div>
        </div>
        {add}
      </div>
      {children}
      <div className="mt-auto flex h-5 items-center">
        {more > 0 && (
          <Link href={href} className="text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground">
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

const ALL = "__all";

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
  const { tasks, row } = useTaskRows(items, today, tomorrow, now, projects);
  const [view, setView] = useState<View>("all");
  const [project, setProject] = useState<string>(ALL);

  const open = tasks.filter((t) => !t.done);
  const inProject = tasks.filter((t) => project === ALL || t.project === project);
  const matches = (t: Task, v: View) =>
    v === "done"
      ? t.done
      : !t.done &&
        (v === "all" || (v === "today" ? t.day !== null && t.day <= today : v === "later" ? t.day !== null && t.day > today : t.day === null));
  const count = (v: View) => inProject.filter((t) => matches(t, v)).length;
  const doneCount = tasks.length - open.length;
  const overdue = open.filter((t) => isOverdue(t, today, now)).length;
  const dueToday = open.filter((t) => t.day !== null && t.day <= today).length;
  const shown = inProject.filter((t) => matches(t, view));
  const used = [...new Set(tasks.map((t) => t.project).filter((p): p is string => p !== null))].sort((a, b) => a.localeCompare(b));

  return (
    <Block
      id="tasks-heading"
      href="/tasks"
      title="Tasks"
      subtitle={
        open.length === 0 ? (
          doneCount > 0 ? `All done · ${doneCount} today` : "Nothing open"
        ) : (
          <span>
            {overdue > 0 && <span className="font-medium text-signal">{overdue} overdue · </span>}
            {dueToday - overdue > 0 && `${dueToday - overdue} today · `}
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
        <div className="flex items-center justify-between gap-2">
          <ToggleGroup
            value={[view]}
            onValueChange={(next) => next.length && setView(next[next.length - 1] as View)}
            spacing={1}
            aria-label="Show tasks"
            className="rounded-full bg-muted p-0.5"
          >
            {VIEWS.map((v) => (
              <ToggleGroupItem
                key={v.value}
                value={v.value}
                className="h-7 gap-1.5 rounded-full px-2.5 text-[0.8125rem] font-normal text-muted-foreground hover:bg-background/60 aria-pressed:bg-background aria-pressed:font-medium aria-pressed:text-foreground dark:hover:bg-card/60 dark:aria-pressed:bg-card"
              >
                {v.label}
                <span className={cn("tabular-nums", v.value === "today" && overdue > 0 ? "text-signal" : "text-faint")}>{count(v.value)}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {used.length > 0 && (
            <Select value={project} onValueChange={(next) => setProject((next as string) ?? ALL)}>
              <SelectTrigger
                size="sm"
                aria-label="Project"
                className="h-8 max-w-36 min-w-0 gap-1.5 rounded-full border-0 bg-muted pr-2.5 pl-3 text-[0.8125rem] text-muted-foreground hover:text-foreground aria-expanded:text-foreground data-[popup-open]:text-foreground dark:bg-muted dark:hover:bg-muted"
              >
                <HugeiconsIcon icon={Folder01Icon} size={14} strokeWidth={1.75} className="text-faint" />
                <SelectValue>{(value: string) => (value === ALL ? "Projects" : value)}</SelectValue>
              </SelectTrigger>
              <SelectContent align="end" className="w-48">
                <SelectItem value={ALL}>All projects</SelectItem>
                {used.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        {shown.length === 0 ? (
          <p className="m-auto px-4 py-8 text-[0.9375rem] text-faint">
            {tasks.length === 0 ? "Nothing to do. Press N to add something." : view === "done" ? "Nothing done yet today." : "Nothing here."}
          </p>
        ) : (
          <ul className="-mx-4 flex flex-col">{shown.slice(0, limit).map((task) => row(task, undefined, true, project === ALL))}</ul>
        )}
      </div>
    </Block>
  );
}

export function TodayNotes({ items, total, now }: { items: Note[]; total: number; now: number }) {
  const notes = useNotes(items, { refreshOnClose: true });
  const shown = notes.list.slice(0, NOTES);
  const more = total - items.length + notes.list.length - shown.length;
  return (
    <Block
      id="notes-heading"
      href="/notes"
      title="Notes"
      subtitle={shown.length > 0 ? `Last edited ${noteTime(shown[0].updatedAt, now)}` : "Nothing written yet"}
      add={
        <button
          type="button"
          onClick={(event) => notes.create(event.currentTarget.getBoundingClientRect())}
          aria-label="New note"
          className="-mr-2 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35"
        >
          <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} className="size-4" />
          Add
        </button>
      }
      more={more}
      noun={["note", "notes"]}
    >
      {shown.length === 0 ? (
        <button
          type="button"
          onClick={(event) => notes.create(event.currentTarget.getBoundingClientRect())}
          className="flex flex-1 items-center justify-center rounded-2xl bg-muted/60 p-8 text-sm text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground"
        >
          Jot down anything. It saves as you type.
        </button>
      ) : (
        <ul className="grid grid-cols-2 gap-4">
          {shown.map((note) => (
            <li key={note.id}>
              <Sticky note={note} now={now} size="small" onOpen={(rect) => notes.open(note.id, rect)} />
            </li>
          ))}
        </ul>
      )}
      <NoteDialog
        note={notes.current}
        isDraft={notes.isDraft}
        saving={notes.saving}
        from={notes.from}
        now={now}
        onChange={notes.update}
        onClose={notes.close}
        onDelete={notes.remove}
      />
    </Block>
  );
}

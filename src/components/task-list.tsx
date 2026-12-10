"use client";

import {
  Alert02Icon,
  AnalyticsUpIcon,
  Calendar03Icon,
  CheckListIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Folder01Icon,
  FolderLibraryIcon,
  Idea01Icon,
  InfinityIcon,
  Notification03Icon,
  RepeatIcon,
  Sun03Icon,
  SunriseIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { startTransition, useOptimistic, useState } from "react";

import { deleteTask, renameTask, setTaskDone, updateTask } from "@/app/actions";
import { DateField, EditorRow, ItemEditor, PriorityField, ProjectField, RepeatField, TimeField } from "@/components/item-fields";
import { DoneGroup, Empty, Group, ItemRow, Keys, ListPage, Numbers, Panel, When } from "@/components/item-row";
import { QuickAdd } from "@/components/quick-add";
import type { Priority } from "@/lib/priority";
import { rankTasks } from "@/lib/task-order";
import { cn } from "@/lib/utils";
import { isOverdue, repeatLabel, whenLabel, type Repeat } from "@/lib/when";

export type Task = {
  id: string;
  text: string;
  day: string | null;
  time: string | null;
  repeat: Repeat | null;
  priority: Priority;
  project: string | null;
  done: boolean;
};

export type View = "date" | "project";

const slug = (name: string) => `project-${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-")}`;

function Views({ value, onChange }: { value: View; onChange: (view: View) => void }) {
  const views: Array<{ value: View; label: string; icon: typeof Calendar03Icon }> = [
    { value: "date", label: "By date", icon: Calendar03Icon },
    { value: "project", label: "By project", icon: Folder01Icon },
  ];
  return (
    <div role="radiogroup" aria-label="Group tasks" className="flex gap-1 self-start rounded-full bg-muted p-0.5">
      {views.map((view) => (
        <button
          key={view.value}
          type="button"
          role="radio"
          aria-checked={value === view.value}
          onClick={() => onChange(view.value)}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/35",
            value === view.value
              ? "bg-background font-medium text-foreground dark:bg-card"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <HugeiconsIcon icon={view.icon} size={15} strokeWidth={1.75} />
          {view.label}
        </button>
      ))}
    </div>
  );
}

type Fields = Pick<Task, "day" | "time" | "repeat" | "priority" | "project">;

type Change =
  | { type: "toggle"; id: string; done: boolean }
  | { type: "rename"; id: string; text: string }
  | ({ type: "update"; id: string } & Fields)
  | { type: "delete"; id: string };

function apply(items: Task[], change: Change): Task[] {
  switch (change.type) {
    case "toggle":
      return items.map((t) => (t.id === change.id ? { ...t, done: change.done } : t));
    case "rename":
      return items.map((t) => (t.id === change.id ? { ...t, text: change.text } : t));
    case "update":
      return items.map((t) =>
        t.id === change.id ? { ...t, day: change.day, time: change.time, repeat: change.repeat, priority: change.priority, project: change.project } : t,
      );
    case "delete":
      return items.filter((t) => t.id !== change.id);
  }
}

function MacStatus({ mac }: { mac: { seen: string; age: number } | null }) {
  const seen = mac?.seen ?? null;
  const age = mac?.age ?? null;
  const connected = age !== null && age < 120;
  return (
    <p className="flex items-center gap-2 text-sm">
      <span className={cn("size-2 shrink-0 rounded-full", connected ? "bg-emerald-500" : "bg-faint/50")} />
      {connected ? (
        <span>
          Mac connected<span className="text-faint"> · checked {age! < 30 ? "just now" : `${Math.round(age!)} s ago`}</span>
        </span>
      ) : (
        <span className="text-muted-foreground">
          {seen
            ? `Mac last seen ${new Date(seen).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" })}`
            : "Mac not connected yet"}
        </span>
      )}
    </p>
  );
}

export function useTaskRows(items: Task[], today: string, tomorrow: string, now: string, projects: string[] = []) {
  const [tasks, change] = useOptimistic(items, apply);

  function run(next: Change, action: () => Promise<void>) {
    startTransition(async () => {
      change(next);
      await action();
    });
  }

  const save = (task: Task, patch: Partial<Fields>) => {
    const next = { day: task.day, time: task.time, repeat: task.repeat, priority: task.priority, project: task.project, ...patch };
    if (next.day === null) {
      next.time = null;
      next.repeat = null;
    }
    run({ type: "update", id: task.id, ...next }, () => updateTask(task.id, next.day, next.time, next.repeat, next.priority, next.project));
  };

  const row = (task: Task, group?: string, flat = false, showProject = true) => {
    const overdue = isOverdue(task, today, now);
    const when = task.day
      ? !flat && (group === "today" || group === "tomorrow")
        ? task.time
        : whenLabel(task.day, task.time, today)
      : null;
    const project = showProject ? task.project : null;
    const aside =
      task.repeat || when || project ? (
        <>
          {project && <When icon={Folder01Icon}>{project}</When>}
          {task.repeat && task.day && !flat && <When icon={RepeatIcon}>{repeatLabel(task.repeat, task.day)}</When>}
          {when && <When icon={task.time ? Clock01Icon : Calendar03Icon}>{when}</When>}
        </>
      ) : undefined;
    return (
      <ItemRow
        key={task.id}
        text={task.text}
        done={task.done}
        priority={task.priority}
        urgent={overdue}
        aside={aside}
        editor={
          <ItemEditor
            label={`Edit "${task.text}"`}
            title={task.text}
            onDelete={() => run({ type: "delete", id: task.id }, () => deleteTask(task.id))}
          >
            <EditorRow label="Date">
              <DateField value={task.day} onChange={(day) => save(task, { day })} today={today} optional />
            </EditorRow>
            <EditorRow label="Time">
              <TimeField value={task.time} onChange={(time) => save(task, { time, day: task.day ?? today })} />
            </EditorRow>
            <EditorRow label="Repeat">
              <RepeatField
                value={task.repeat}
                onChange={(repeat) => save(task, { repeat, day: task.day ?? today })}
                day={task.day ?? today}
              />
            </EditorRow>
            <EditorRow label="Priority">
              <PriorityField value={task.priority} onChange={(priority) => save(task, { priority })} />
            </EditorRow>
            <EditorRow label="Project">
              <ProjectField value={task.project} onChange={(project) => save(task, { project })} projects={projects} />
            </EditorRow>
          </ItemEditor>
        }
        onToggle={() => run({ type: "toggle", id: task.id, done: !task.done }, () => setTaskDone(task.id, !task.done))}
        onDelete={() => run({ type: "delete", id: task.id }, () => deleteTask(task.id))}
        onRename={(value) => run({ type: "rename", id: task.id, text: value }, () => renameTask(task.id, value))}
      />
    );
  };

  return { tasks, row };
}

export function TaskList({
  items,
  today,
  tomorrow,
  now,
  mac,
  morning,
  projects,
  by: initialBy,
}: {
  items: Task[];
  today: string;
  tomorrow: string;
  now: string;
  mac: { seen: string; age: number } | null;
  morning: string;
  projects: string[];
  by: View;
}) {
  const { tasks, row } = useTaskRows(items, today, tomorrow, now, projects);
  const [by, setBy] = useState<View>(initialBy);
  const show = (view: View, anchor?: string) => {
    setBy(view);
    window.history.replaceState(null, "", view === "project" ? "?by=project" : window.location.pathname);
    if (anchor) requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const open = rankTasks(
    tasks.filter((t) => !t.done),
    today,
    now,
  );
  const done = tasks.filter((t) => t.done);
  const byPriority = (a: Task, b: Task) => b.priority - a.priority;
  const groups = [
    { key: "overdue", label: "Overdue", icon: Alert02Icon, items: open.filter((t) => isOverdue(t, today, now)) },
    { key: "today", label: "Today", icon: Sun03Icon, items: open.filter((t) => t.day === today && !isOverdue(t, today, now)) },
    { key: "tomorrow", label: "Tomorrow", icon: SunriseIcon, items: open.filter((t) => t.day === tomorrow) },
    { key: "later", label: "Later", icon: Calendar03Icon, items: open.filter((t) => t.day !== null && t.day > tomorrow) },
    { key: "anytime", label: "Anytime", icon: InfinityIcon, items: open.filter((t) => t.day === null).sort(byPriority) },
  ].filter((group) => group.items.length > 0);

  const names = [...new Set(open.map((t) => t.project).filter((p): p is string => p !== null))].sort((a, b) => a.localeCompare(b));
  const byProject = [
    ...names.map((name) => ({ key: slug(name), label: name, icon: Folder01Icon, items: open.filter((t) => t.project === name) })),
    { key: "none", label: "No project", icon: InfinityIcon, items: open.filter((t) => t.project === null) },
  ].filter((group) => group.items.length > 0);
  const shown = by === "project" ? byProject : groups;

  const count = (key: string) => groups.find((g) => g.key === key)?.items.length ?? 0;
  const overdue = count("overdue");
  const dueToday = count("today");

  return (
    <ListPage
      title="Tasks"
      summary={
        open.length === 0
          ? done.length > 0
            ? "Everything done for today"
            : "Nothing planned"
          : [overdue > 0 && `${overdue} overdue`, `${dueToday} today`, `${open.length - overdue - dueToday} more`, done.length > 0 && `${done.length} done`]
              .filter(Boolean)
              .join(", ")
      }
      action={<QuickAdd projects={projects} />}
      aside={
        <>
          <Panel title="Overview" icon={AnalyticsUpIcon}>
            <Numbers
              items={[
                { label: "Overdue", value: overdue, tone: "signal" },
                { label: "Today", value: dueToday },
                { label: "Done", value: done.length },
              ]}
            />
          </Panel>
          {names.length > 0 && (
            <Panel title="Projects" icon={FolderLibraryIcon}>
              <ul className="-mx-2 flex flex-col">
                {byProject.map((group) => (
                  <li key={group.key}>
                    <button
                      type="button"
                      onClick={() => show("project", group.key)}
                      className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm outline-none transition-colors hover:bg-hover focus-visible:bg-hover"
                    >
                      <HugeiconsIcon icon={group.icon} size={16} strokeWidth={1.75} className="shrink-0 text-faint" />
                      <span className={cn("min-w-0 flex-1 truncate", group.key === "none" && "text-muted-foreground")}>{group.label}</span>
                      <span className="text-faint tabular-nums">{group.items.length}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <Panel title="Notifications" icon={Notification03Icon}>
            <MacStatus mac={mac} />
            <p className="text-sm text-muted-foreground">
              Tasks with a date remind you at their time, or {morning} when they have none. Also in the bell at the top.
            </p>
          </Panel>
          <Panel title="Tips" icon={Idea01Icon}>
            <Keys
              items={[
                ["fri", "Due a weekday"],
                ["at 15:00", "Today at a time"],
                ["in 2h", "In a while"],
                ["24.12 9am", "A date"],
                ["every mon 9:00", "Repeating"],
                ["!high", "Priority"],
                ["#home", "Project"],
                ["N", "New task"],
                ["⌘K", "Everything else"],
              ]}
            />
          </Panel>
        </>
      }
    >
      {open.length > 0 && (
        <div className="flex px-2 pt-2 sm:px-3">
          <Views value={by} onChange={(view) => show(view)} />
        </div>
      )}
      {shown.length > 0 ? (
        shown.map((group) => (
          <Group key={group.key} id={group.key} icon={group.icon} label={group.label} count={group.items.length} tone={group.key === "overdue" ? "signal" : undefined}>
            {group.items.map((t) => row(t, by === "date" ? group.key : undefined, false, by === "date"))}
          </Group>
        ))
      ) : (
        <Empty icon={done.length > 0 ? CheckmarkCircle02Icon : CheckListIcon} title={done.length > 0 ? "All done" : "Nothing to do"}>
          {done.length > 0 ? "Everything is ticked off for today." : "Press N and type something like “Call the bank fri 10:00”."}
        </Empty>
      )}
      {done.length > 0 && (
        <DoneGroup icon={CheckmarkCircle02Icon} count={done.length}>
          {done.map((t) => row(t))}
        </DoneGroup>
      )}
    </ListPage>
  );
}

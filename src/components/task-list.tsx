"use client";

import {
  Alert02Icon,
  AnalyticsUpIcon,
  Calendar03Icon,
  CheckListIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Delete02Icon,
  Folder01Icon,
  FolderLibraryIcon,
  Idea01Icon,
  InfinityIcon,
  RepeatIcon,
  Search01Icon,
  Sun03Icon,
  SunriseIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { startTransition, useEffect, useOptimistic, useState } from "react";

import {
  deleteTask,
  deleteTasks,
  renameTask,
  reorderTasks,
  setTaskDone,
  updateTask,
} from "@/app/actions";
import { ConfirmDelete } from "@/components/confirm-delete";
import {
  DateField,
  EditorRow,
  ItemEditor,
  PriorityField,
  ProjectField,
  RepeatField,
  TimeField,
} from "@/components/item-fields";
import {
  Empty,
  Group,
  ItemRow,
  Keys,
  ListPage,
  Numbers,
  Panel,
  When,
} from "@/components/item-row";
import { TabPill } from "@/components/motion";
import { QuickAdd } from "@/components/quick-add";
import {
  ALL,
  matchesPriority,
  matchesProject,
  byPosition,
  matchesQuery,
  PriorityFilter,
  ProjectFilter,
  projectsOf,
  SearchField,
  useSettledOrder,
} from "@/components/task-filters";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Priority } from "@/lib/priority";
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
  position: number | null;
  done: boolean;
};

export type View = "date" | "project";

const slug = (name: string) =>
  `project-${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-")}`;

function Views({
  value,
  onChange,
}: {
  value: View;
  onChange: (view: View) => void;
}) {
  const views: Array<{
    value: View;
    label: string;
    icon: typeof Calendar03Icon;
  }> = [
    { value: "date", label: "By date", icon: Calendar03Icon },
    { value: "project", label: "By project", icon: Folder01Icon },
  ];
  return (
    <ToggleGroup
      value={[value]}
      onValueChange={(next) =>
        next.length && onChange(next[next.length - 1] as View)
      }
      spacing={1}
      aria-label="Group tasks"
      className="rounded-full p-0.5"
    >
      {views.map((view) => (
        <ToggleGroupItem
          key={view.value}
          value={view.value}
          className="relative isolate h-7 gap-1.5 rounded-full px-3 text-[0.8125rem] font-normal text-muted-foreground hover:bg-transparent hover:text-foreground aria-pressed:bg-transparent aria-pressed:text-foreground"
        >
          {value === view.value && <TabPill id="task-view" />}
          <HugeiconsIcon icon={view.icon} size={14} strokeWidth={1.75} />
          {view.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

type Fields = Pick<Task, "day" | "time" | "repeat" | "priority" | "project">;

type Change =
  | { type: "toggle"; id: string; done: boolean }
  | { type: "rename"; id: string; text: string }
  | ({ type: "update"; id: string } & Fields)
  | { type: "delete"; id: string }
  | { type: "delete-many"; ids: string[] }
  | { type: "reorder"; ids: string[] };

function apply(items: Task[], change: Change): Task[] {
  switch (change.type) {
    case "toggle":
      return items.map((t) =>
        t.id === change.id ? { ...t, done: change.done } : t,
      );
    case "rename":
      return items.map((t) =>
        t.id === change.id ? { ...t, text: change.text } : t,
      );
    case "update":
      return items.map((t) =>
        t.id === change.id
          ? {
              ...t,
              day: change.day,
              time: change.time,
              repeat: change.repeat,
              priority: change.priority,
              project: change.project,
            }
          : t,
      );
    case "delete":
      return items.filter((t) => t.id !== change.id);
    case "reorder": {
      const place = new Map(change.ids.map((id, index) => [id, index]));
      return items.map((t) =>
        place.has(t.id) ? { ...t, position: place.get(t.id)! } : t,
      );
    }
    case "delete-many": {
      const gone = new Set(change.ids);
      return items.filter((t) => !gone.has(t.id));
    }
  }
}

function MacStatus({ mac }: { mac: { seen: string; age: number } | null }) {
  const seen = mac?.seen ?? null;
  const age = mac?.age ?? null;
  const connected = age !== null && age < 120;
  return (
    <p className="flex items-center gap-2 text-sm">
      <span
        className={cn(
          "size-2 shrink-0 rounded-full",
          connected ? "bg-emerald-500" : "bg-faint/50",
        )}
      />
      {connected ? (
        <span>
          Mac connected
          <span className="text-faint">
            {" "}
            · checked {age! < 30 ? "just now" : `${Math.round(age!)} s ago`}
          </span>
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

export function useTaskRows(
  items: Task[],
  today: string,
  tomorrow: string,
  now: string,
  projects: string[] = [],
) {
  const [tasks, change] = useOptimistic(items, apply);
  const [selected, setSelected] = useState<Set<string> | null>(null);

  const toggleSelected = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  function run(next: Change, action: () => Promise<void>) {
    startTransition(async () => {
      change(next);
      await action();
    });
  }

  const save = (task: Task, patch: Partial<Fields>) => {
    const next = {
      day: task.day,
      time: task.time,
      repeat: task.repeat,
      priority: task.priority,
      project: task.project,
      ...patch,
    };
    if (next.day === null) {
      next.time = null;
      next.repeat = null;
    }
    run({ type: "update", id: task.id, ...next }, () =>
      updateTask(
        task.id,
        next.day,
        next.time,
        next.repeat,
        next.priority,
        next.project,
      ),
    );
  };

  const row = (
    task: Task,
    group?: string,
    flat = false,
    showProject = true,
    sortable = false,
  ) => {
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
          {task.repeat && task.day && !flat && (
            <When icon={RepeatIcon}>{repeatLabel(task.repeat, task.day)}</When>
          )}
          {when && (
            <When icon={task.time ? Clock01Icon : Calendar03Icon}>{when}</When>
          )}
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
            onDelete={() =>
              run({ type: "delete", id: task.id }, () => deleteTask(task.id))
            }
          >
            <EditorRow label="Date">
              <DateField
                value={task.day}
                onChange={(day) => save(task, { day })}
                today={today}
                optional
              />
            </EditorRow>
            <EditorRow label="Time">
              <TimeField
                value={task.time}
                onChange={(time) =>
                  save(task, { time, day: task.day ?? today })
                }
              />
            </EditorRow>
            <EditorRow label="Repeat">
              <RepeatField
                value={task.repeat}
                onChange={(repeat) =>
                  save(task, { repeat, day: task.day ?? today })
                }
                day={task.day ?? today}
              />
            </EditorRow>
            <EditorRow label="Priority">
              <PriorityField
                value={task.priority}
                onChange={(priority) => save(task, { priority })}
              />
            </EditorRow>
            <EditorRow label="Project">
              <ProjectField
                value={task.project}
                onChange={(project) => save(task, { project })}
                projects={projects}
              />
            </EditorRow>
          </ItemEditor>
        }
        onToggle={() =>
          run({ type: "toggle", id: task.id, done: !task.done }, () =>
            setTaskDone(task.id, !task.done),
          )
        }
        onDelete={() =>
          run({ type: "delete", id: task.id }, () => deleteTask(task.id))
        }
        onRename={(value) =>
          run({ type: "rename", id: task.id, text: value }, () =>
            renameTask(task.id, value),
          )
        }
        selected={selected?.has(task.id)}
        onSelect={selected ? () => toggleSelected(task.id) : undefined}
        sortId={sortable && !selected ? task.id : undefined}
      />
    );
  };

  const selection = {
    active: selected !== null,
    ids: selected ?? new Set<string>(),
    start: () => setSelected(new Set()),
    stop: () => setSelected(null),
    set: (ids: string[]) => setSelected(new Set(ids)),
    remove: (ids: string[]) => {
      setSelected(null);
      if (ids.length === 0) return;
      run({ type: "delete-many", ids }, () => deleteTasks(ids));
    },
  };

  const reorder = (ids: string[]) =>
    run({ type: "reorder", ids }, () => reorderTasks(ids));

  return { tasks, row, selection, reorder };
}

export function TaskList({
  items,
  today,
  tomorrow,
  now,
  mac,
  projects,
  by: initialBy,
}: {
  items: Task[];
  today: string;
  tomorrow: string;
  now: string;
  mac: { seen: string; age: number } | null;
  projects: string[];
  by: View;
}) {
  const { tasks, row, selection, reorder } = useTaskRows(
    items,
    today,
    tomorrow,
    now,
    projects,
  );
  const [by, setBy] = useState<View>(initialBy);
  const show = (view: View, anchor?: string) => {
    setBy(view);
    window.history.replaceState(
      null,
      "",
      view === "project" ? "?by=project" : window.location.pathname,
    );
    if (anchor)
      requestAnimationFrame(() =>
        document
          .getElementById(anchor)
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
  };

  const [query, setQuery] = useState("");
  const [project, setProject] = useState(ALL);
  const [priority, setPriority] = useState(ALL);
  const [showDone, setShowDone] = useState(true);

  const { sorted, late } = useSettledOrder(tasks, today, now);
  const open = sorted.filter((t) => !t.done);
  const done = sorted.filter((t) => t.done);
  const filtering = query.trim() !== "" || project !== ALL || priority !== ALL;
  const visible = sorted.filter(
    (t) =>
      (showDone || !t.done) &&
      matchesQuery(t, query) &&
      matchesProject(t, project) &&
      matchesPriority(t, priority),
  );
  const byPriority = (a: Task, b: Task) =>
    Number(a.done) - Number(b.done) ||
    byPosition(a, b) ||
    b.priority - a.priority;
  const groups = [
    {
      key: "overdue",
      label: "Overdue",
      icon: Alert02Icon,
      items: visible.filter(late),
    },
    {
      key: "today",
      label: "Today",
      icon: Sun03Icon,
      items: visible.filter((t) => t.day === today && !late(t)),
    },
    {
      key: "tomorrow",
      label: "Tomorrow",
      icon: SunriseIcon,
      items: visible.filter((t) => t.day === tomorrow),
    },
    {
      key: "later",
      label: "Later",
      icon: Calendar03Icon,
      items: visible.filter((t) => t.day !== null && t.day > tomorrow),
    },
    {
      key: "anytime",
      label: "Anytime",
      icon: InfinityIcon,
      items: visible.filter((t) => t.day === null).sort(byPriority),
    },
  ].filter((group) => group.items.length > 0);

  const names = projectsOf(sorted);
  const byProject = [
    ...names.map((name) => ({
      key: slug(name),
      label: name,
      icon: Folder01Icon,
      items: visible.filter((t) => t.project === name),
    })),
    {
      key: "none",
      label: "No project",
      icon: InfinityIcon,
      items: visible.filter((t) => t.project === null),
    },
  ].filter((group) => group.items.length > 0);
  const shown = by === "project" ? byProject : groups;
  const projectCounts = [
    ...names.map((name) => ({
      key: slug(name),
      label: name,
      icon: Folder01Icon,
      count: open.filter((t) => t.project === name).length,
    })),
    {
      key: "none",
      label: "No project",
      icon: InfinityIcon,
      count: open.filter((t) => t.project === null).length,
    },
  ].filter((group) => group.count > 0);

  const picked = visible.filter((t) => selection.ids.has(t.id));
  const allPicked = visible.length > 0 && picked.length === visible.length;
  const { active: selecting, stop: stopSelecting } = selection;
  const sortable = by === "date" && !selecting;

  useEffect(() => {
    if (!selecting) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector("[role=dialog], [role=alertdialog]")) return;
      stopSelecting();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selecting, stopSelecting]);

  const overdue = open.filter(late).length;
  const dueToday = open.filter((t) => t.day === today && !late(t)).length;
  const clear = () => {
    setQuery("");
    setProject(ALL);
    setPriority(ALL);
    setShowDone(true);
  };

  return (
    <ListPage
      title="Tasks"
      summary={
        open.length === 0
          ? done.length > 0
            ? "Everything done for today"
            : "Nothing planned"
          : [
              overdue > 0 && `${overdue} overdue`,
              `${dueToday} today`,
              `${open.length - overdue - dueToday} more`,
              done.length > 0 && `${done.length} done`,
            ]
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
                {projectCounts.map((group) => (
                  <li key={group.key}>
                    <button
                      type="button"
                      onClick={() => {
                        clear();
                        show("project", group.key);
                      }}
                      className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm outline-none transition-colors hover:bg-hover focus-visible:bg-hover"
                    >
                      <HugeiconsIcon
                        icon={group.icon}
                        size={16}
                        strokeWidth={1.75}
                        className="shrink-0 text-faint"
                      />
                      <span
                        className={cn(
                          "min-w-0 flex-1 truncate",
                          group.key === "none" && "text-muted-foreground",
                        )}
                      >
                        {group.label}
                      </span>
                      <span className="text-faint tabular-nums">
                        {group.count}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <MacStatus mac={mac} />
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
                ["/", "Search"],
                ["⌘K", "Everything else"],
              ]}
            />
          </Panel>
        </>
      }
    >
      {sorted.length > 0 && (
        <div className="flex flex-col gap-3 px-4 pb-2">
          <SearchField value={query} onChange={setQuery} shortcut="/" />
          {selecting ? (
            <div className="flex h-8 items-center justify-between gap-3.5 animate-in fade-in duration-200 motion-reduce:animate-none">
              <label className="flex min-w-0 cursor-pointer items-center gap-3.5 pl-[18px] select-none">
                <Checkbox
                  checked={allPicked}
                  indeterminate={picked.length > 0 && !allPicked}
                  onCheckedChange={() =>
                    selection.set(allPicked ? [] : visible.map((t) => t.id))
                  }
                  aria-label={allPicked ? "Select none" : "Select all"}
                  className="mx-px size-[18px] rounded-[5px] border-[1.5px] border-foreground/30 transition-[background-color,border-color] duration-200 ease-out hover:border-foreground/60 [&_[data-slot=checkbox-indicator]>svg]:size-3"
                />
                <span className="truncate text-[0.9375rem] tabular-nums">
                  {picked.length > 0 ? (
                    <>
                      {picked.length}{" "}
                      <span className="text-muted-foreground">
                        of {visible.length} selected
                      </span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">
                      Select all {visible.length}
                    </span>
                  )}
                </span>
              </label>
              <div className="-mr-3 flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={selection.stop}
                  className="h-8 rounded-full px-3 text-[0.8125rem] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35"
                >
                  Cancel
                </button>
                <ConfirmDelete
                  title={`Delete ${picked.length} ${picked.length === 1 ? "task" : "tasks"}?`}
                  description="They will be gone for good."
                  onConfirm={() => selection.remove(picked.map((t) => t.id))}
                  trigger={
                    <button
                      type="button"
                      disabled={picked.length === 0}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] text-destructive outline-none transition-colors hover:bg-destructive/10 focus-visible:ring-2 focus-visible:ring-destructive/35 disabled:pointer-events-none disabled:opacity-40"
                    >
                      <HugeiconsIcon
                        icon={Delete02Icon}
                        size={14}
                        strokeWidth={1.75}
                      />
                      Delete
                    </button>
                  }
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Views value={by} onChange={(view) => show(view)} />
              <div className="flex flex-wrap items-center gap-2">
                <ProjectFilter
                  value={project}
                  onChange={setProject}
                  projects={names}
                  none
                />
                <PriorityFilter value={priority} onChange={setPriority} />
                <Toggle
                  pressed={showDone}
                  onPressedChange={setShowDone}
                  size="sm"
                  aria-label="Show done tasks"
                  className="h-7 gap-1.5 rounded-full bg-transparent px-3 text-[0.8125rem] font-normal text-muted-foreground hover:bg-transparent hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
                >
                  <HugeiconsIcon
                    icon={CheckmarkCircle02Icon}
                    size={14}
                    strokeWidth={1.75}
                    className={showDone ? "text-foreground" : "text-faint"}
                  />
                  Done
                  <span className="text-faint tabular-nums">{done.length}</span>
                </Toggle>
                <button
                  type="button"
                  onClick={selection.start}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35"
                >
                  <HugeiconsIcon
                    icon={CheckListIcon}
                    size={14}
                    strokeWidth={1.75}
                    className="text-faint"
                  />
                  Select
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      <div
        key={by}
        className="flex flex-col gap-2 animate-in fade-in duration-200 motion-reduce:animate-none"
      >
        {shown.length > 0 ? (
          shown.map((group) => {
            const left = group.items.filter((t) => !t.done).length;
            return (
              <Group
                key={group.key}
                id={group.key}
                icon={group.icon}
                label={group.label}
                count={left > 0 ? left : "all done"}
                tone={
                  group.key === "overdue" && left > 0 ? "signal" : undefined
                }
                sortable={
                  sortable
                    ? {
                        ids: group.items
                          .filter((t) => !t.done)
                          .map((t) => t.id),
                        onReorder: reorder,
                      }
                    : undefined
                }
              >
                {group.items.map((t) =>
                  row(
                    t,
                    by === "date" ? group.key : undefined,
                    false,
                    by === "date",
                    sortable && !t.done,
                  ),
                )}
              </Group>
            );
          })
        ) : filtering || (!showDone && done.length > 0) ? (
          <Empty icon={Search01Icon} title="No matching tasks">
            <span className="flex flex-col items-center gap-4">
              Try other words or filters.
              <Button
                variant="secondary"
                size="sm"
                onClick={clear}
                className="rounded-full px-4"
              >
                Clear filters
              </Button>
            </span>
          </Empty>
        ) : (
          <Empty
            icon={done.length > 0 ? CheckmarkCircle02Icon : CheckListIcon}
            title={done.length > 0 ? "All done" : "Nothing to do"}
          >
            {done.length > 0
              ? "Everything is ticked off for today."
              : "Press N and type something like “Call the bank fri 10:00”."}
          </Empty>
        )}
      </div>
    </ListPage>
  );
}

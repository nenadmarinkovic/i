"use client";

import {
  Alert02Icon,
  Calendar03Icon,
  CheckListIcon,
  CheckmarkCircle02Icon,
  Delete02Icon,
  Folder01Icon,
  FolderLibraryIcon,
  InfinityIcon,
  Search01Icon,
  Sun03Icon,
  SunriseIcon,
  KeyboardIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { startTransition, useDeferredValue, useEffect, useState } from "react";

import { ConfirmDelete } from "@/components/confirm-delete";
import {
  DragGhost,
  Empty,
  Group,
  Keys,
  ListPage,
  Panel,
} from "@/components/item-row";
import { QuickAdd } from "@/components/quick-add";
import {
  ALL,
  matchesPriority,
  matchesProject,
  byPosition,
  matchesQuery,
  NONE,
  PriorityFilter,
  ProjectFilter,
  projectsOf,
  SearchField,
  useSettledOrder,
} from "@/components/task-filters";
import { Accordion } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Toggle } from "@/components/ui/toggle";
import {
  verticalListSortingStrategy,
  type SortingStrategy,
} from "@dnd-kit/sortable";
import { SortableList } from "@/components/sortable";
import { useTaskRows, type Task } from "@/components/use-task-rows";
import { ViewTabs } from "@/components/view-tabs";
import { useCollapsed } from "@/lib/use-collapsed";
import { useMounted } from "@/lib/use-now";
import { cn } from "@/lib/utils";

export type { Task } from "@/components/use-task-rows";

export type View = "date" | "project";

const slug = (name: string) =>
  `project-${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-")}`;

const VIEWS = [
  { value: "project" as const, label: "By project", icon: Folder01Icon },
  { value: "date" as const, label: "By date", icon: Calendar03Icon },
];

function MacStatus({ mac }: { mac: { seen: string; age: number } | null }) {
  const mounted = useMounted();
  const seen = mac?.seen ?? null;
  const age = mac?.age ?? null;
  const connected = age !== null && age < 120;
  return (
    <p className="flex items-center gap-2 text-sm">
      <span
        className={cn(
          "size-2 shrink-0 rounded-full",
          connected ? "bg-positive" : "bg-faint/50",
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
          {!seen
            ? "Mac not connected yet"
            : mounted
              ? `Mac last seen ${new Date(seen).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" })}`
              : "Mac last seen"}
        </span>
      )}
    </p>
  );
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
  const { tasks, row, selection, reorder, move } = useTaskRows(
    items,
    today,
    now,
    projects,
  );
  const [by, setBy] = useState<View>(initialBy);
  const [collapsed, setOpen] = useCollapsed(by);
  const show = (view: View, anchor?: string) => {
    setBy(view);
    window.history.replaceState(
      null,
      "",
      view === "date" ? "?by=date" : window.location.pathname,
    );
    if (anchor)
      requestAnimationFrame(() =>
        document
          .getElementById(anchor)
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
  };

  const [query, setQuery] = useState("");
  const search = useDeferredValue(query);
  const [project, setProject] = useState(ALL);
  const [priority, setPriority] = useState(ALL);
  const [showDone, setShowDone] = useState(true);

  const { sorted, late } = useSettledOrder(tasks, today, now);
  const open = sorted.filter((t) => !t.done);
  const done = sorted.filter((t) => t.done);
  const filtering = query.trim() !== "" || project !== ALL || priority !== ALL;
  const [preview, setPreview] = useState<{
    id: string;
    project: string | null;
    ids: string[];
  } | null>(null);
  const filtered = sorted.filter(
    (t) =>
      (showDone || !t.done) &&
      matchesQuery(t, search) &&
      matchesProject(t, project) &&
      matchesPriority(t, priority),
  );
  const visible = preview
    ? filtered.map((t) => {
        const at = preview.ids.indexOf(t.id);
        return {
          ...t,
          ...(t.id === preview.id ? { project: preview.project } : null),
          ...(at >= 0 ? { position: at } : null),
        };
      })
    : filtered;
  const manual = (a: Task, b: Task) =>
    Number(a.done) - Number(b.done) || byPosition(a, b);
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
      items: visible.filter((t) => t.project === name).sort(manual),
    })),
    {
      key: "none",
      label: "No project",
      icon: InfinityIcon,
      items: visible.filter((t) => t.project === null).sort(manual),
    },
  ].filter((group) => group.items.length > 0);
  const shown = by === "project" ? byProject : groups;
  const projectCounts = [
    ...names.map((name) => ({
      key: slug(name),
      filter: name,
      label: name,
      icon: Folder01Icon,
      count: open.filter((t) => t.project === name).length,
    })),
    {
      key: "none",
      filter: NONE,
      label: "No project",
      icon: InfinityIcon,
      count: open.filter((t) => t.project === null).length,
    },
  ].filter((group) => group.count > 0);

  const picked = visible.filter((t) => selection.ids.has(t.id));
  const allPicked = visible.length > 0 && picked.length === visible.length;
  const { active: selecting, stop: stopSelecting } = selection;
  const sortable = !selecting;
  const across = sortable && by === "project";
  const keyOf = new Map(
    byProject.flatMap((g) => g.items.map((t) => [t.id, g.key] as const)),
  );
  const projectOfKey = (key: string | undefined) => {
    const group = byProject.find((g) => g.key === key);
    return !group || group.key === "none" ? null : group.label;
  };
  const movable = byProject
    .filter((g) => !collapsed.has(g.key))
    .flatMap((g) => g.items.filter((t) => !t.done).map((t) => t.id));
  const original = (id: string) =>
    tasks.find((t) => t.id === id)?.project ?? null;
  const settle = () => startTransition(() => setPreview(null));
  const commit = (active: string, ids: string[]) => {
    const target = projectOfKey(keyOf.get(active));
    settle();
    if (target !== original(active)) move(active, target, ids);
    else reorder(ids);
  };
  const onMove = (ids: string[], active: string, over: string) => {
    const target = keyOf.get(over);
    if (target && target !== keyOf.get(active)) {
      const project = projectOfKey(target);
      settle();
      if (project !== original(active)) move(active, project, ids);
      else reorder(ids);
      return;
    }
    commit(active, ids);
  };
  const strategy: SortingStrategy = (args) => {
    const active = movable[args.activeIndex];
    const over = movable[args.overIndex];
    if (!active || !over || keyOf.get(active) !== keyOf.get(over)) return null;
    return verticalListSortingStrategy(args);
  };
  const onOver = (active: string | null, over: string | null) => {
    if (!active) {
      settle();
      return;
    }
    if (!over) return;
    const from = keyOf.get(active);
    const target = over.startsWith("group:") ? over.slice(6) : keyOf.get(over);
    if (!target || target === from) return;
    const rest = movable.filter((id) => id !== active);
    let at = rest.indexOf(over);
    if (at < 0) {
      const last = rest.findLastIndex((id) => keyOf.get(id) === target);
      at = last < 0 ? rest.length : last + 1;
    } else if (movable.indexOf(active) < movable.indexOf(over)) {
      at += 1;
    }
    const ids = [...rest.slice(0, at), active, ...rest.slice(at)];
    setPreview({ id: active, project: projectOfKey(target), ids });
  };
  const onDropOn = (active: string, target: string) => {
    const project = projectOfKey(target.slice(6));
    const ids = preview?.ids ?? movable;
    settle();
    if (project !== original(active)) move(active, project, ids);
    else reorder(ids);
  };
  const hover =
    preview && preview.project !== original(preview.id)
      ? keyOf.get(preview.id)
      : undefined;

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
      card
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
      action={
        <>
          <QuickAdd projects={projects} />
        </>
      }
      aside={
        <>
          {names.length > 0 && (
            <Panel title="Projects" icon={FolderLibraryIcon}>
              <ul className="-mx-2 flex flex-col">
                {projectCounts.map((group) => (
                  <li key={group.key}>
                    <button
                      type="button"
                      aria-pressed={project === group.filter}
                      onClick={() =>
                        setProject(project === group.filter ? ALL : group.filter)
                      }
                      className={cn(
                        "flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm outline-none transition-colors hover:bg-tint focus-visible:bg-tint",
                        project === group.filter && "bg-tint-strong hover:bg-tint-strong",
                      )}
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
        </>
      }
      extra={
        <Panel title="Typing a task" icon={KeyboardIcon}>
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
      }
    >
      {sorted.length > 0 && (
        <div className="flex flex-col gap-3 px-4 pb-2">
          <SearchField value={query} onChange={setQuery} shortcut="/" />
          {selecting ? (
            <div className="flex h-8 items-center justify-between gap-3.5 animate-in fade-in duration-200 motion-reduce:animate-none">
              <label className="flex min-w-0 cursor-pointer items-center gap-3.5 pl-4.5 select-none">
                <Checkbox
                  checked={allPicked}
                  indeterminate={picked.length > 0 && !allPicked}
                  onCheckedChange={() =>
                    selection.set(allPicked ? [] : visible.map((t) => t.id))
                  }
                  aria-label={allPicked ? "Select none" : "Select all"}
                  className="mx-px size-4.5 rounded-[5px] border-[1.5px] border-foreground/30 transition-[background-color,border-color] duration-200 ease-out hover:border-foreground/60 [&_[data-slot=checkbox-indicator]>svg]:size-3"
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
              <ViewTabs
                id="task-view"
                label="Group tasks"
                value={by}
                onChange={(view) => show(view)}
                tabs={VIEWS}
              />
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
                  className="h-7 gap-1.5 rounded-full bg-transparent px-3 text-[0.8125rem] font-normal text-muted-foreground hover:bg-transparent hover:text-foreground aria-pressed:bg-tint-strong aria-pressed:text-foreground"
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
          <SortableList
            ids={movable}
            onReorder={onMove}
            onDropOn={onDropOn}
            onOver={onOver}
            onStay={(active) => preview && commit(active, preview.ids)}
            overlay={(id) => {
              const task = tasks.find((t) => t.id === id);
              return task ? (
                <DragGhost text={task.text} urgent={late(task)} />
              ) : null;
            }}
            strategy={strategy}
            disabled={!across}
          >
            <Accordion
              multiple
              value={shown
                .map((g) => g.key)
                .filter((key) => !collapsed.has(key))}
              onValueChange={(open) =>
                setOpen(
                  shown.map((g) => g.key),
                  open as string[],
                )
              }
              className="gap-1"
            >
              {shown.map((group) => {
                const left = group.items.filter((t) => !t.done).length;
                return (
                  <Group
                    key={group.key}
                    id={group.key}
                    value={group.key}
                    icon={group.icon}
                    label={group.label}
                    count={left > 0 ? left : "all done"}
                    tone={
                      group.key === "overdue" && left > 0 ? "alert" : undefined
                    }
                    dropId={across ? `group:${group.key}` : undefined}
                    highlight={hover === group.key}
                    sortable={
                      sortable && !across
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
              })}
            </Accordion>
          </SortableList>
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

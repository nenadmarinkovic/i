"use client";

import {
  Calendar03Icon,
  Clock01Icon,
  Folder01Icon,
  RepeatIcon,
} from "@hugeicons/core-free-icons";
import {
  startTransition,
  useCallback,
  useMemo,
  useOptimistic,
  useState,
} from "react";

import {
  deleteTask,
  deleteTasks,
  renameTask,
  moveTask,
  reorderTasks,
  setTaskDone,
  updateTask,
} from "@/app/actions";
import {
  DateField,
  EditorRow,
  ItemEditor,
  PriorityField,
  ProjectField,
  RepeatField,
  TimeField,
} from "@/components/item-fields";
import { cheer } from "@/components/cheer";
import { ItemRow, When } from "@/components/item-row";
import type { Priority } from "@/lib/priority";
import { runAction } from "@/lib/run-action";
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

type Fields = Pick<Task, "day" | "time" | "repeat" | "priority" | "project">;

type Change =
  | { type: "toggle"; id: string; done: boolean }
  | { type: "rename"; id: string; text: string }
  | ({ type: "update"; id: string } & Fields)
  | { type: "delete"; id: string }
  | { type: "delete-many"; ids: string[] }
  | { type: "reorder"; ids: string[] }
  | { type: "move"; id: string; project: string | null; ids: string[] };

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
    case "reorder":
    case "move": {
      const place = new Map(change.ids.map((id, index) => [id, index]));
      return items.map((t) => ({
        ...t,
        ...(change.type === "move" && t.id === change.id
          ? { project: change.project }
          : null),
        ...(place.has(t.id) ? { position: place.get(t.id)! } : null),
      }));
    }
    case "delete-many": {
      const gone = new Set(change.ids);
      return items.filter((t) => !gone.has(t.id));
    }
  }
}

export function useTaskRows(
  items: Task[],
  today: string,
  now: string,
  projects: string[] = [],
) {
  const [tasks, change] = useOptimistic(items, apply);
  const [selected, setSelected] = useState<Set<string> | null>(null);

  const toggleSelected = useCallback(
    (id: string) =>
      setSelected((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
    [],
  );

  const run = useCallback(
    (next: Change, action: () => Promise<void>) => {
      startTransition(async () => {
        change(next);
        await runAction(action);
      });
    },
    [change],
  );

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
        onToggle={() => {
          if (!task.done) cheer(task.id);
          run({ type: "toggle", id: task.id, done: !task.done }, () =>
            setTaskDone(task.id, !task.done),
          );
        }}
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

  const selection = useMemo(
    () => ({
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
    }),
    [selected, run],
  );

  const reorder = useCallback(
    (ids: string[]) => run({ type: "reorder", ids }, () => reorderTasks(ids)),
    [run],
  );

  const move = useCallback(
    (id: string, project: string | null, ids: string[]) =>
      run({ type: "move", id, project, ids }, () => moveTask(id, project, ids)),
    [run],
  );

  return { tasks, row, selection, reorder, move };
}


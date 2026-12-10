"use client";

import { startTransition, useOptimistic } from "react";

import { deleteTodo, renameTodo, setTodoDone, updateTodo } from "@/app/actions";
import { DateField, ItemEditor, PriorityField } from "@/components/item-fields";
import {
  DoneGroup,
  Empty,
  Group,
  ItemRow,
  Keys,
  ListPage,
  Numbers,
  Panel,
} from "@/components/item-row";
import { QuickAdd } from "@/components/quick-add";
import type { Priority } from "@/lib/priority";
import { dayLabel } from "@/lib/when";

type Todo = { id: string; text: string; day: string | null; priority: Priority; done: boolean };

type Change =
  | { type: "toggle"; id: string; done: boolean }
  | { type: "rename"; id: string; text: string }
  | { type: "update"; id: string; day: string | null; priority: Priority }
  | { type: "delete"; id: string };

function apply(todos: Todo[], change: Change): Todo[] {
  switch (change.type) {
    case "toggle":
      return todos.map((t) =>
        t.id === change.id ? { ...t, done: change.done } : t,
      );
    case "rename":
      return todos.map((t) =>
        t.id === change.id ? { ...t, text: change.text } : t,
      );
    case "update":
      return todos.map((t) =>
        t.id === change.id ? { ...t, day: change.day, priority: change.priority } : t,
      );
    case "delete":
      return todos.filter((t) => t.id !== change.id);
  }
}

export function TodoList({ items, today, tomorrow }: { items: Todo[]; today: string; tomorrow: string }) {
  const [todos, change] = useOptimistic(items, apply);

  function run(next: Change, action: () => Promise<void>) {
    startTransition(async () => {
      change(next);
      await action();
    });
  }

  const byPriority = (a: Todo, b: Todo) => b.priority - a.priority || (a.day ?? "9999").localeCompare(b.day ?? "9999");
  const open = todos.filter((t) => !t.done).sort(byPriority);
  const done = todos.filter((t) => t.done);
  const groups = [
    { key: "overdue", label: "Overdue", items: open.filter((t) => t.day !== null && t.day < today) },
    { key: "today", label: "Today", items: open.filter((t) => t.day === today) },
    { key: "upcoming", label: "Upcoming", items: open.filter((t) => t.day !== null && t.day > today) },
    { key: "anytime", label: "Anytime", items: open.filter((t) => t.day === null) },
  ].filter((group) => group.items.length > 0);

  const save = (todo: Todo, day: string | null, priority: Priority) =>
    run({ type: "update", id: todo.id, day, priority }, () => updateTodo(todo.id, day, priority));

  const row = (todo: Todo, group?: string) => (
    <ItemRow
      key={todo.id}
      text={todo.text}
      done={todo.done}
      priority={todo.priority}
      urgent={group === "overdue"}
      aside={
        todo.day && group !== "today" && !todo.done
          ? todo.day === tomorrow
            ? "Tomorrow"
            : dayLabel(todo.day, today)
          : undefined
      }
      editor={
        <ItemEditor label={`Details of "${todo.text}"`}>
          <DateField value={todo.day} onChange={(day) => save(todo, day, todo.priority)} today={today} optional />
          <PriorityField value={todo.priority} onChange={(priority) => save(todo, todo.day, priority)} />
        </ItemEditor>
      }
      onToggle={() =>
        run({ type: "toggle", id: todo.id, done: !todo.done }, () =>
          setTodoDone(todo.id, !todo.done),
        )
      }
      onDelete={() =>
        run({ type: "delete", id: todo.id }, () => deleteTodo(todo.id))
      }
      onRename={(value) =>
        run({ type: "rename", id: todo.id, text: value }, () =>
          renameTodo(todo.id, value),
        )
      }
    />
  );

  const total = todos.length;
  const progress = total > 0 ? Math.round((done.length / total) * 100) : 0;

  return (
    <ListPage
      title="Todo"
      summary={
        total === 0
          ? "Nothing planned for today"
          : open.length === 0
            ? "Everything done for today"
            : `${open.length} open, ${done.length} done today`
      }
      action={<QuickAdd kind="todo" />}
      aside={
        <>
          <Numbers
            items={[
              { label: "Open", value: open.length },
              { label: "High", value: open.filter((t) => t.priority === 3).length, tone: "signal" },
              { label: "Done", value: done.length },
            ]}
          />
          {total > 0 && (
            <Panel title="Progress">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-muted-foreground">
                  {done.length} of {total}
                </span>
                <span className="font-medium tabular-nums">{progress}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-foreground transition-[width] duration-500 ease-out"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </Panel>
          )}
          <Panel title="Shortcuts">
            <Keys
              items={[
                ["N", "New todo"],
                ["Click", "Rename"],
                ["⌘K", "Everything else"],
                ["Esc", "Cancel"],
              ]}
            />
          </Panel>
        </>
      }
    >
      {groups.length > 0 ? (
        groups.map((group) => (
          <Group key={group.key} label={group.label} count={group.items.length} tone={group.key === "overdue" ? "signal" : undefined}>
            {group.items.map((t) => row(t, group.key))}
          </Group>
        ))
      ) : (
        <Empty>
          {done.length > 0
            ? "All done for today. Nice."
            : "Nothing to do yet. Press N to add something."}
        </Empty>
      )}
      {done.length > 0 && <DoneGroup count={done.length}>{done.map((t) => row(t))}</DoneGroup>}
    </ListPage>
  );
}

"use client";

import { startTransition, useOptimistic } from "react";

import { deleteTodo, renameTodo, setTodoDone } from "@/app/actions";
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

type Todo = { id: string; text: string; done: boolean };

type Change =
  | { type: "toggle"; id: string; done: boolean }
  | { type: "rename"; id: string; text: string }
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
    case "delete":
      return todos.filter((t) => t.id !== change.id);
  }
}

export function TodoList({ items }: { items: Todo[] }) {
  const [todos, change] = useOptimistic(items, apply);

  function run(next: Change, action: () => Promise<void>) {
    startTransition(async () => {
      change(next);
      await action();
    });
  }

  const open = todos.filter((t) => !t.done);
  const done = todos.filter((t) => t.done);

  const row = (todo: Todo) => (
    <ItemRow
      key={todo.id}
      text={todo.text}
      done={todo.done}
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
              { label: "Done today", value: done.length },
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
                ["Esc", "Cancel"],
              ]}
            />
          </Panel>
        </>
      }
    >
      {open.length > 0 ? (
        <Group label="To do" count={open.length}>
          {open.map(row)}
        </Group>
      ) : (
        <Empty>
          {done.length > 0
            ? "All done for today. Nice."
            : "Nothing to do yet. Press N to add something."}
        </Empty>
      )}
      {done.length > 0 && <DoneGroup count={done.length}>{done.map(row)}</DoneGroup>}
    </ListPage>
  );
}

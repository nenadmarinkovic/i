"use client";

import { startTransition, useOptimistic, useState } from "react";

import { addTodo, deleteTodo, renameTodo, setTodoDone } from "@/app/actions";
import { Composer } from "@/components/composer";
import { DoneToggle, Empty, ItemRow } from "@/components/item-row";

type Todo = { id: string; text: string; done: boolean };

type Change =
  | { type: "add"; todo: Todo }
  | { type: "toggle"; id: string; done: boolean }
  | { type: "rename"; id: string; text: string }
  | { type: "delete"; id: string };

function apply(todos: Todo[], change: Change): Todo[] {
  switch (change.type) {
    case "add":
      return [...todos, change.todo];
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
  const [text, setText] = useState("");
  const [showDone, setShowDone] = useState(false);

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

  return (
    <div className="flex flex-col gap-4">
      <Composer
        id="todo"
        label="Add todo"
        placeholder="Add a todo"
        shortcut="n"
        value={text}
        onChange={setText}
        onSubmit={(value) => {
          const id = crypto.randomUUID();
          setText("");
          run({ type: "add", todo: { id, text: value, done: false } }, () =>
            addTodo(id, value),
          );
        }}
      />

      {open.length > 0 ? (
        <ul className="-mx-2 flex flex-col">{open.map(row)}</ul>
      ) : (
        <Empty>
          {done.length > 0
            ? "All done for today. Nice."
            : "Nothing to do yet. Press N to add something."}
        </Empty>
      )}

      {done.length > 0 && (
        <div className="flex flex-col gap-1">
          <DoneToggle
            count={done.length}
            open={showDone}
            onToggle={() => setShowDone((v) => !v)}
          />
          {showDone && <ul className="-mx-2 flex flex-col">{done.map(row)}</ul>}
        </div>
      )}
    </div>
  );
}

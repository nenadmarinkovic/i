"use client";

import {
  Cancel01Icon,
  PlusSignIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  startTransition,
  useEffect,
  useOptimistic,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { addTodo, deleteTodo, setTodoDone } from "@/app/actions";
import { Hint } from "@/components/hint";
import { pill } from "@/components/pill";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

type Todo = { id: string; text: string; done: boolean };

type Change =
  | { type: "add"; todo: Todo }
  | { type: "toggle"; id: string; done: boolean }
  | { type: "delete"; id: string };

function apply(todos: Todo[], change: Change): Todo[] {
  switch (change.type) {
    case "add":
      return [
        ...todos.filter((t) => !t.done),
        change.todo,
        ...todos.filter((t) => t.done),
      ];
    case "toggle":
      return todos.map((t) =>
        t.id === change.id ? { ...t, done: change.done } : t,
      );
    case "delete":
      return todos.filter((t) => t.id !== change.id);
  }
}

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

export function TodoList({ items }: { items: Todo[] }) {
  const [todos, change] = useOptimistic(items, apply);
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== "n" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      if (isTyping(event.target) || document.querySelector("[role=dialog]"))
        return;
      event.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function run(next: Change, action: () => Promise<void>) {
    startTransition(async () => {
      change(next);
      await action();
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    const id = crypto.randomUUID();
    setText("");
    run({ type: "add", todo: { id, text: value, done: false } }, () =>
      addTodo(id, value),
    );
  }

  const open = todos.filter((t) => !t.done).length;

  return (
    <div className="flex flex-col gap-3">
      <form
        onSubmit={submit}
        className="flex h-11 items-center gap-2 rounded-full border bg-card pr-1.5 pl-4 transition-[border-color,box-shadow] duration-200 ease-out hover:border-foreground/20 focus-within:border-foreground/45 focus-within:ring-4 focus-within:ring-ring/25 focus-within:hover:border-foreground/45"
      >
        <label htmlFor="todo" className="sr-only">
          New todo
        </label>
        <input
          ref={input}
          id="todo"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setText("");
              event.currentTarget.blur();
            }
          }}
          placeholder="Add a todo"
          autoComplete="off"
          maxLength={300}
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
        {text.trim() ? (
          <Hint label="Add" keys={["Enter"]}>
            <button
              type="submit"
              aria-label="Add todo"
              className={cn(pill.primaryIcon, "size-8")}
            >
              <HugeiconsIcon icon={PlusSignIcon} size={16} strokeWidth={2} />
            </button>
          </Hint>
        ) : (
          !focused && <Kbd className="mr-1.5">N</Kbd>
        )}
      </form>

      {todos.length > 0 ? (
        <ul className="flex flex-col">
          {todos.map((todo) => (
            <li key={todo.id} className="group flex items-center gap-3 py-1.5">
              <button
                type="button"
                onClick={() =>
                  run({ type: "toggle", id: todo.id, done: !todo.done }, () =>
                    setTodoDone(todo.id, !todo.done),
                  )
                }
                aria-label={
                  todo.done
                    ? `Mark "${todo.text}" as not done`
                    : `Mark "${todo.text}" as done`
                }
                aria-pressed={todo.done}
                className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-full border outline-none transition-[background-color,border-color,scale] duration-200 ease-out focus-visible:ring-3 focus-visible:ring-ring/35 active:scale-90",
                  todo.done
                    ? "border-foreground bg-foreground text-background"
                    : "border-foreground/25 hover:border-foreground/60",
                )}
              >
                {todo.done && (
                  <HugeiconsIcon
                    icon={Tick02Icon}
                    size={12}
                    strokeWidth={2.5}
                  />
                )}
              </button>
              <span
                className={cn(
                  "min-w-0 flex-1 text-[1.0625rem] leading-snug text-pretty transition-colors duration-200",
                  todo.done &&
                    "text-muted-foreground line-through decoration-foreground/25",
                )}
              >
                {todo.text}
              </span>
              <button
                type="button"
                onClick={() =>
                  run({ type: "delete", id: todo.id }, () =>
                    deleteTodo(todo.id),
                  )
                }
                aria-label={`Delete "${todo.text}"`}
                className={cn(
                  pill.ghostIcon,
                  "size-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-sm:opacity-100",
                )}
              >
                <HugeiconsIcon icon={Cancel01Icon} size={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nothing to do. Press N to add something.
        </p>
      )}

      {todos.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {open === 0 ? "All done for today" : `${open} open`}
        </p>
      )}
    </div>
  );
}

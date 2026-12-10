"use client";

import { PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import { Hint } from "@/components/hint";
import { pill } from "@/components/pill";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

export function Composer({
  id,
  label,
  placeholder,
  shortcut,
  value,
  onChange,
  onSubmit,
  children,
}: {
  id: string;
  label: string;
  placeholder: string;
  shortcut: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  children?: ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== shortcut ||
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
  }, [shortcut]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = value.trim();
    if (trimmed) onSubmit(trimmed);
  }

  const ready = value.trim().length > 0;

  return (
    <div className="flex flex-col gap-2">
      <form
        onSubmit={submit}
        className="group/composer flex h-12 items-center gap-3 rounded-2xl border bg-card pr-2 pl-4 shadow-[0_1px_2px_rgb(0_0_0/0.03)] transition-[border-color,box-shadow] duration-200 ease-out hover:border-foreground/15 focus-within:border-foreground/35 focus-within:ring-4 focus-within:ring-ring/20 focus-within:hover:border-foreground/35"
      >
        <HugeiconsIcon
          icon={PlusSignIcon}
          size={18}
          strokeWidth={1.75}
          aria-hidden
          className="shrink-0 text-faint transition-colors duration-200 group-focus-within/composer:text-foreground"
        />
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <input
          ref={input}
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              onChange("");
              event.currentTarget.blur();
            }
          }}
          placeholder={placeholder}
          autoComplete="off"
          maxLength={300}
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-faint"
        />
        {ready ? (
          <Hint label="Add" keys={["Enter"]}>
            <button
              type="submit"
              aria-label={label}
              className={cn(
                pill.primary,
                "h-8 px-3.5 animate-in fade-in zoom-in-95 duration-150",
              )}
            >
              Add
            </button>
          </Hint>
        ) : (
          !focused && <Kbd className="mr-1.5">{shortcut.toUpperCase()}</Kbd>
        )}
      </form>
      {children}
    </div>
  );
}

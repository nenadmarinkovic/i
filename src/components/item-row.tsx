"use client";

import { Cancel01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState, type ReactNode } from "react";

import { pill } from "@/components/pill";
import { cn } from "@/lib/utils";

export function ItemRow({
  text,
  done,
  urgent,
  aside,
  onToggle,
  onDelete,
  onRename,
}: {
  text: string;
  done: boolean;
  urgent?: boolean;
  aside?: ReactNode;
  onToggle: () => void;
  onDelete: () => void;
  onRename?: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);

  function save() {
    setEditing(false);
    const next = draft.trim();
    if (next && next !== text) onRename?.(next);
    else setDraft(text);
  }

  return (
    <li className="group/row flex min-h-11 items-center gap-3 rounded-xl px-2 transition-colors hover:bg-muted/55 animate-in fade-in slide-in-from-top-1 duration-200 motion-reduce:animate-none">
      <button
        type="button"
        onClick={onToggle}
        aria-label={
          done ? `Mark "${text}" as not done` : `Mark "${text}" as done`
        }
        aria-pressed={done}
        className={cn(
          "flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] outline-none transition-[background-color,border-color,scale] duration-200 ease-out focus-visible:ring-3 focus-visible:ring-ring/35 active:scale-90",
          done
            ? "border-foreground bg-foreground text-background"
            : urgent
              ? "border-signal/70 hover:border-signal hover:bg-signal/10"
              : "border-foreground/25 hover:border-foreground/60 hover:bg-foreground/5",
        )}
      >
        {done && (
          <HugeiconsIcon
            icon={Tick02Icon}
            size={12}
            strokeWidth={2.75}
            className="animate-in zoom-in-50 duration-200"
          />
        )}
      </button>

      {editing ? (
        <input
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={save}
          onKeyDown={(event) => {
            if (event.key === "Enter") save();
            if (event.key === "Escape") {
              setDraft(text);
              setEditing(false);
            }
          }}
          maxLength={300}
          aria-label="Edit text"
          className="min-w-0 flex-1 bg-transparent py-2 text-[1.0625rem] leading-snug outline-none"
        />
      ) : (
        <span
          onClick={() => onRename && !done && setEditing(true)}
          className={cn(
            "min-w-0 flex-1 py-2 text-[1.0625rem] leading-snug text-pretty transition-colors duration-200",
            onRename && !done && "cursor-text",
            done && "text-faint line-through decoration-faint/60",
          )}
        >
          {text}
        </span>
      )}

      {aside && (
        <span
          className={cn(
            "shrink-0 text-sm tabular-nums",
            done
              ? "text-faint"
              : urgent
                ? "font-medium text-signal"
                : "text-muted-foreground",
          )}
        >
          {aside}
        </span>
      )}

      <button
        type="button"
        onClick={onDelete}
        aria-label={`Delete "${text}"`}
        className={cn(
          pill.ghostIcon,
          "-mr-1 size-7 opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 max-sm:opacity-60",
        )}
      >
        <HugeiconsIcon icon={Cancel01Icon} size={14} />
      </button>
    </li>
  );
}

export function DoneToggle({
  count,
  open,
  onToggle,
}: {
  count: number;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="eyebrow inline-flex items-center gap-1.5 self-start rounded-md py-1 transition-colors duration-150 hover:text-muted-foreground"
    >
      Done today · {count}
      <svg
        viewBox="0 0 12 12"
        aria-hidden
        className={cn(
          "size-3 transition-transform duration-200",
          open && "rotate-180",
        )}
      >
        <path
          d="M3 4.5 6 7.5 9 4.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-2 py-3 text-[0.9375rem] text-faint">{children}</p>;
}

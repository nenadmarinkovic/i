"use client";

import {
  Cancel01Icon,
  Delete02Icon,
  Note01Icon,
  PlusSignIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import { deleteNote, saveNote } from "@/app/actions";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import {
  COLOR_NAMES,
  NOTE_COLORS,
  noteColor,
  type NoteColor,
} from "@/lib/note-colors";
import { noteParts, noteTime } from "@/lib/note-text";
import { cn } from "@/lib/utils";

export type Note = {
  id: string;
  body: string;
  color: string | null;
  updatedAt: string;
};

const SAVE_MS = 600;

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

export function Sticky({
  note,
  now,
  size = "large",
  onOpen,
}: {
  note: Note;
  now: number;
  size?: "large" | "small";
  onOpen: (from: DOMRect) => void;
}) {
  const { title } = noteParts(note.body);
  const rest = note.body.split("\n").slice(1).join("\n").trim();
  return (
    <button
      type="button"
      onClick={(event) => onOpen(event.currentTarget.getBoundingClientRect())}
      className={cn(
        "group/sticky relative flex w-full flex-col overflow-hidden rounded-md text-left outline-none transition-transform duration-200 ease-out",
        "hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/40 motion-reduce:transition-none",
        NOTE_COLORS[noteColor(note)].note,
        size === "large"
          ? "aspect-square gap-3 p-5 sm:p-6"
          : "aspect-[2/1] gap-1 p-4",
      )}
    >
      <span
        className={cn(
          "font-medium text-pretty",
          size === "large"
            ? "line-clamp-2 text-[1.0625rem] leading-snug"
            : "line-clamp-1 text-sm leading-snug",
        )}
      >
        {title}
      </span>
      {rest && (
        <span
          className={cn(
            "leading-relaxed whitespace-pre-line",
            size === "large"
              ? "line-clamp-[8] text-[0.9375rem] opacity-80"
              : "line-clamp-2 text-xs opacity-75",
          )}
        >
          {rest}
        </span>
      )}
      <span
        className={cn(
          "mt-auto tabular-nums opacity-55",
          size === "large" ? "text-xs" : "text-[0.6875rem]",
        )}
        suppressHydrationWarning
      >
        {noteTime(note.updatedAt, now)}
      </span>
    </button>
  );
}

function Swatches({
  value,
  onChange,
}: {
  value: NoteColor;
  onChange: (color: NoteColor) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Colour"
      className="flex items-center gap-1.5"
    >
      {COLOR_NAMES.map((name) => (
        <button
          key={name}
          type="button"
          role="radio"
          aria-checked={value === name}
          aria-label={NOTE_COLORS[name].label}
          onClick={() => onChange(name)}
          className={cn(
            "flex size-6 items-center justify-center rounded-full outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-current",
            NOTE_COLORS[name].swatch,
          )}
        >
          {value === name && (
            <HugeiconsIcon
              icon={Tick02Icon}
              size={13}
              strokeWidth={2.5}
              className="text-black/70"
            />
          )}
        </button>
      ))}
    </div>
  );
}

export function useNotes(items: Note[], { refreshOnClose = false } = {}) {
  const [notes, setNotes] = useState(items);
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Note | null>(null);
  const [from, setFrom] = useState<DOMRect | null>(null);
  const [saving, startSaving] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<{
    id: string;
    body: string;
    color: string | null;
  } | null>(null);
  const router = useRouter();

  const current = draft ?? notes.find((n) => n.id === openId) ?? null;

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const next = pending.current;
    pending.current = null;
    if (next) startSaving(() => saveNote(next.id, next.body, next.color));
  }, []);

  useEffect(() => {
    window.addEventListener("beforeunload", flush);
    return () => {
      window.removeEventListener("beforeunload", flush);
      flush();
    };
  }, [flush]);

  const open = useCallback(
    (id: string, rect: DOMRect | null = null) => {
      flush();
      setDraft(null);
      setFrom(rect);
      setOpenId(id);
    },
    [flush],
  );

  const create = useCallback(
    (rect: DOMRect | null = null) => {
      flush();
      const last = notes[0];
      const color = last
        ? COLOR_NAMES[
            (COLOR_NAMES.indexOf(noteColor(last)) + 1) % COLOR_NAMES.length
          ]
        : "yellow";
      setFrom(rect);
      setOpenId(null);
      setDraft({
        id: crypto.randomUUID(),
        body: "",
        color,
        updatedAt: new Date().toISOString(),
      });
    },
    [flush, notes],
  );

  const close = useCallback(() => {
    const changed = pending.current !== null;
    flush();
    setDraft(null);
    setOpenId(null);
    setNotes((list) => list.filter((n) => n.body.trim()));
    if (refreshOnClose && changed) router.refresh();
  }, [flush, refreshOnClose, router]);

  function update(patch: Partial<Pick<Note, "body" | "color">>) {
    if (!current) return;
    const updated = {
      ...current,
      ...patch,
      updatedAt:
        patch.body !== undefined ? new Date().toISOString() : current.updatedAt,
    };
    if (draft) {
      if (!updated.body.trim()) return setDraft(updated);
      setDraft(null);
      setOpenId(updated.id);
      setNotes((list) => [updated, ...list]);
    } else {
      setNotes((list) =>
        patch.body !== undefined
          ? [updated, ...list.filter((n) => n.id !== updated.id)]
          : list.map((n) => (n.id === updated.id ? updated : n)),
      );
    }
    if (!updated.body.trim() && draft) return;
    pending.current = {
      id: updated.id,
      body: updated.body,
      color: updated.color,
    };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_MS);
  }

  function remove() {
    if (!current) return;
    if (timer.current) clearTimeout(timer.current);
    pending.current = null;
    const id = current.id;
    const wasDraft = draft !== null;
    setNotes((list) => list.filter((n) => n.id !== id));
    setDraft(null);
    setOpenId(null);
    if (!wasDraft) {
      startSaving(() => deleteNote(id));
    }
  }

  const list = notes.filter((n) => n.body.trim());

  return {
    list,
    current,
    isDraft: draft !== null,
    from,
    saving,
    open,
    create,
    close,
    update,
    remove,
  };
}

export function NoteDialog({
  note,
  isDraft,
  saving,
  from,
  now,
  onChange,
  onClose,
  onDelete,
}: {
  note: Note | null;
  isDraft: boolean;
  saving: boolean;
  from: DOMRect | null;
  now: number;
  onChange: (patch: Partial<Pick<Note, "body" | "color">>) => void;
  onClose: () => void;
  onDelete: () => void;
}) {
  const color = note ? noteColor(note) : "yellow";

  const popup = useCallback(
    (element: HTMLDivElement | null) => {
      if (!element || !from) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const to = element.getBoundingClientRect();
      if (!to.width || !to.height) return;
      const dx = from.left + from.width / 2 - (to.left + to.width / 2);
      const dy = from.top + from.height / 2 - (to.top + to.height / 2);
      element.animate(
        [
          {
            transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width}, ${from.height / to.height})`,
            borderRadius: "6px",
          },
          { transform: "none", borderRadius: "8px" },
        ],
        { duration: 420, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" },
      );
      element
        .querySelector("[data-note-inner]")
        ?.animate(
          [{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }],
          { duration: 420, easing: "ease-out" },
        );
    },
    [from],
  );

  return (
    <Dialog open={note !== null} onOpenChange={(value) => !value && onClose()}>
      <DialogContent
        ref={popup}
        showCloseButton={false}
        className={cn(
          "gap-0 overflow-hidden rounded-lg p-0 sm:max-w-xl",
          from && "data-open:animate-none",
          NOTE_COLORS[color].note,
        )}
      >
        <DialogTitle className="sr-only">
          {note && note.body.trim() ? noteParts(note.body).title : "New note"}
        </DialogTitle>
        <DialogDescription className="sr-only">
          Saved as you type.
        </DialogDescription>
        <div data-note-inner className="flex flex-col">
          <div className="flex items-center justify-between gap-4 px-6 pt-5 sm:px-8 sm:pt-6">
            <Swatches
              value={color}
              onChange={(next) => onChange({ color: next })}
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex size-8 items-center justify-center rounded-full opacity-60 outline-none transition hover:bg-black/5 hover:opacity-100 focus-visible:ring-2 focus-visible:ring-current dark:hover:bg-white/10"
            >
              <HugeiconsIcon icon={Cancel01Icon} size={17} strokeWidth={2} />
            </button>
          </div>
          {note && (
            <textarea
              key={note.id}
              autoFocus
              value={note.body}
              onChange={(event) => onChange({ body: event.target.value })}
              maxLength={20_000}
              placeholder={"Title\n\nWrite anything…"}
              aria-label="Note"
              className="field-sizing-content max-h-[60vh] min-h-[22rem] w-full resize-none bg-transparent px-6 py-5 text-[1.0625rem] leading-relaxed outline-none placeholder:text-current placeholder:opacity-40 sm:px-8"
            />
          )}
          <div className="flex items-center justify-between gap-4 px-6 pb-5 text-xs sm:px-8 sm:pb-6">
            <span className="opacity-60" suppressHydrationWarning>
              {isDraft
                ? "New note"
                : saving
                  ? "Saving…"
                  : note
                    ? `Saved · edited ${noteTime(note.updatedAt, now)}`
                    : ""}
            </span>
            {isDraft ? (
              <button
                type="button"
                onClick={onDelete}
                className="-mr-2 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm opacity-70 outline-none transition hover:bg-black/5 hover:opacity-100 focus-visible:ring-2 focus-visible:ring-current dark:hover:bg-white/10"
              >
                <HugeiconsIcon
                  icon={Delete02Icon}
                  size={15}
                  strokeWidth={1.75}
                />
                Discard
              </button>
            ) : (
              <ConfirmDelete
                title={`Delete “${note ? noteParts(note.body).title : "note"}”?`}
                description="This note will be gone for good."
                onConfirm={onDelete}
                trigger={
                  <button
                    type="button"
                    className="-mr-2 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm opacity-70 outline-none transition hover:bg-black/5 hover:opacity-100 focus-visible:ring-2 focus-visible:ring-current dark:hover:bg-white/10"
                  >
                    <HugeiconsIcon
                      icon={Delete02Icon}
                      size={15}
                      strokeWidth={1.75}
                    />
                    Delete
                  </button>
                }
              />
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function NoteBoard({
  items,
  initial,
  fresh,
}: {
  items: Note[];
  initial: string | null;
  fresh: boolean;
}) {
  const notes = useNotes(items);
  const { list, open, create, close } = notes;
  const router = useRouter();
  const [now] = useState(() => Date.now());

  useEffect(() => {
    if (!initial && !fresh) return;
    router.replace("/notes", { scroll: false });
    requestAnimationFrame(() => {
      if (fresh) create();
      else if (initial && items.some((n) => n.id === initial)) open(initial);
    });
  }, [initial, fresh, items, router, create, open]);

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
      create();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [create]);

  return (
    <div className="flex flex-col gap-12 sm:gap-14">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
        <div className="flex flex-col gap-3">
          <h1 className="font-display text-[2.25rem] leading-none tracking-tight sm:text-[2.75rem]">
            Notes
          </h1>
          <p className="text-[0.9375rem] text-muted-foreground">
            {list.length === 0
              ? "Nothing written yet"
              : `${list.length} ${list.length === 1 ? "note" : "notes"}, saved as you type`}
          </p>
        </div>
        <Button
          size="lg"
          onClick={() => create()}
          className="h-11 gap-2.5 rounded-full pr-2 pl-2 text-[0.9375rem] transition-colors duration-200 hover:bg-primary/85 max-sm:pr-4"
        >
          <span className="flex size-7 items-center justify-center rounded-full bg-primary-foreground/15">
            <HugeiconsIcon
              icon={PlusSignIcon}
              strokeWidth={2.25}
              className="size-4"
            />
          </span>
          New note
          <Kbd className="ml-0.5 h-6 min-w-6 rounded-full bg-primary-foreground/12 text-primary-foreground/70 max-sm:hidden">
            N
          </Kbd>
        </Button>
      </header>

      <ul className="grid grid-cols-2 gap-5 sm:gap-7 md:grid-cols-3 xl:grid-cols-4">
        <li>
          <button
            type="button"
            onClick={(event) =>
              create(event.currentTarget.getBoundingClientRect())
            }
            className="flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-md bg-muted/60 text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <span className="flex size-11 items-center justify-center rounded-full bg-background dark:bg-card">
              <HugeiconsIcon
                icon={list.length ? PlusSignIcon : Note01Icon}
                size={20}
                strokeWidth={1.75}
              />
            </span>
            <span className="text-sm">
              {list.length ? "New note" : "Write your first note"}
            </span>
          </button>
        </li>
        {list.map((note) => (
          <li key={note.id}>
            <Sticky
              note={note}
              now={now}
              onOpen={(rect) => open(note.id, rect)}
            />
          </li>
        ))}
      </ul>

      <NoteDialog
        note={notes.current}
        isDraft={notes.isDraft}
        saving={notes.saving}
        from={notes.from}
        now={now}
        onChange={notes.update}
        onClose={close}
        onDelete={notes.remove}
      />
    </div>
  );
}

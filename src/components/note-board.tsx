"use client";

import {
  Cancel01Icon,
  Delete02Icon,
  Note01Icon,
  PlusSignIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { createPortal } from "react-dom";

import { deleteNote, reorderNotes, saveNote } from "@/app/actions";
import { ConfirmDelete } from "@/components/confirm-delete";
import { PRESS, SPRING } from "@/components/motion";
import {
  Grip,
  SortableList,
  useSortableItem,
  useSorting,
} from "@/components/sortable";
import { Button } from "@/components/ui/button";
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

type StickyProps = {
  note: Note;
  now: number;
  size?: "large" | "small";
  shared?: boolean;
  open?: boolean;
  onOpen: () => void;
};

export function SortableSticky(props: StickyProps) {
  const drag = useSortableItem(props.note.id);
  return (
    <li ref={(node) => drag.setNode(node)} style={drag.style}>
      <Sticky {...props} drag={drag} />
    </li>
  );
}

export function Sticky({
  note,
  now,
  size = "large",
  shared = true,
  open = false,
  onOpen,
  drag,
}: StickyProps & { drag?: ReturnType<typeof useSortableItem> }) {
  const sorting = useSorting();
  const { title } = noteParts(note.body);
  const rest = note.body.split("\n").slice(1).join("\n").trim();
  return (
    <motion.button
      type="button"
      {...drag?.props}
      layoutId={shared && !sorting.active ? `note-${note.id}` : undefined}
      data-note-id={note.id}
      transition={SPRING}
      whileHover={{ y: -3, transition: PRESS }}
      whileTap={{ y: 1, scale: 0.97, transition: PRESS }}
      animate={
        drag?.dragging ? { scale: 1.04, rotate: -1.5 } : { scale: 1, rotate: 0 }
      }
      onClick={() => {
        if (!sorting.dropped()) onOpen();
      }}
      style={{ borderRadius: 6 }}
      className={cn(
        "group/sticky relative flex w-full flex-col overflow-hidden text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
        NOTE_COLORS[noteColor(note)][size === "large" ? "note" : "soft"],
        size === "large" ? "aspect-square" : "aspect-8/5",
        drag && "cursor-grab active:cursor-grabbing",
        open && "invisible",
      )}
    >
      {drag && (
        <Grip
          className={cn(
            "pointer-events-none absolute opacity-60",
            size === "large"
              ? "top-3 right-3 size-3"
              : "top-2.5 right-2.5 size-2.5",
          )}
        />
      )}
      <motion.span
        layout={!sorting.active}
        transition={SPRING}
        className={cn(
          "flex flex-1 flex-col",
          size === "large" ? "gap-3 p-5 sm:p-6" : "gap-1 p-4",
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
      </motion.span>
    </motion.button>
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
        <motion.button
          key={name}
          type="button"
          role="radio"
          aria-checked={value === name}
          aria-label={NOTE_COLORS[name].label}
          onClick={() => onChange(name)}
          whileHover={{ scale: 1.18 }}
          whileTap={{ scale: 0.82 }}
          transition={PRESS}
          className={cn(
            "flex size-6 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-current",
            NOTE_COLORS[name].swatch,
          )}
        >
          <AnimatePresence initial={false}>
            {value === name && (
              <motion.span
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={PRESS}
                className="flex"
              >
                <HugeiconsIcon
                  icon={Tick02Icon}
                  size={13}
                  strokeWidth={2.5}
                  className="text-black/70"
                />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      ))}
    </div>
  );
}

export function useNotes(items: Note[], { refreshOnClose = false } = {}) {
  const [notes, setNotes] = useState(items);
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Note | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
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
    (id: string) => {
      flush();
      setDraft(null);
      setFresh(null);
      setOpenId(id);
    },
    [flush],
  );

  const create = useCallback(() => {
    flush();
    const last = notes[0];
    const color = last
      ? COLOR_NAMES[
          (COLOR_NAMES.indexOf(noteColor(last)) + 1) % COLOR_NAMES.length
        ]
      : "yellow";
    const id = crypto.randomUUID();
    setOpenId(null);
    setFresh(id);
    setDraft({
      id,
      body: "",
      color,
      updatedAt: new Date().toISOString(),
    });
  }, [flush, notes]);

  const close = useCallback(() => {
    const changed = pending.current !== null;
    flush();
    setDraft(null);
    setFresh(null);
    setOpenId(null);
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
      setNotes((list) => list.map((n) => (n.id === updated.id ? updated : n)));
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

  function reorder(ids: string[]) {
    setNotes((list) => {
      const byId = new Map(list.map((n) => [n.id, n]));
      const queue = ids.filter((id) => byId.has(id));
      const moved = new Set(queue);
      return list.map((n) => (moved.has(n.id) ? byId.get(queue.shift()!)! : n));
    });
    startSaving(() => reorderNotes(ids));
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

  const list = notes;

  return {
    list,
    current,
    isDraft: draft !== null,
    fresh,
    saving,
    open,
    create,
    close,
    update,
    remove,
    reorder,
  };
}

type DialogProps = {
  note: Note | null;
  isDraft: boolean;
  saving: boolean;
  now: number;
  onChange: (patch: Partial<Pick<Note, "body" | "color">>) => void;
  onClose: () => void;
  onDelete: () => void;
};

const noop = () => () => {};

function hasSticky(id: string) {
  return document.querySelector(`[data-note-id="${CSS.escape(id)}"]`) !== null;
}

function useModal(onClose: () => void) {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const root = layer.current?.closest("[data-note-layer]");
    const hidden = [...document.body.children].filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement && el !== root && !el.inert,
    );
    hidden.forEach((el) => (el.inert = true));
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector("[role=alertdialog]")) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      hidden.forEach((el) => (el.inert = false));
      document.documentElement.style.overflow = overflow;
      previous?.focus({ preventScroll: true });
    };
  }, [onClose]);
  return layer;
}

function NotePanel({
  note,
  isDraft,
  saving,
  now,
  onChange,
  onClose,
  onDelete,
}: DialogProps & { note: Note }) {
  const color = noteColor(note);
  const layer = useModal(onClose);
  const [shared] = useState(() => hasSticky(note.id));
  const fallback = { opacity: 0, scale: 0.96, y: 8 };
  return (
    <div
      ref={layer}
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <motion.div
        layoutId={`note-${note.id}`}
        layoutCrossfade={false}
        role="dialog"
        aria-modal="true"
        aria-label={note.body.trim() ? noteParts(note.body).title : "New note"}
        initial={shared ? undefined : fallback}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={shared && hasSticky(note.id) ? undefined : fallback}
        transition={SPRING}
        style={{ borderRadius: 8 }}
        className={cn(
          "pointer-events-auto w-full max-w-xl overflow-hidden",
          NOTE_COLORS[color].note,
        )}
      >
        <motion.div layout transition={SPRING} className="flex flex-col">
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
              className="field-sizing-content max-h-[60vh] min-h-88 w-full resize-none bg-transparent px-6 py-5 text-[1.0625rem] leading-relaxed outline-none placeholder:text-current placeholder:opacity-40 sm:px-8"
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
        </motion.div>
      </motion.div>
    </div>
  );
}

export function NoteDialog(props: DialogProps) {
  const client = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  if (!client) return null;
  const { note } = props;
  return createPortal(
    <div data-note-layer>
      <AnimatePresence>
        {note && (
          <motion.div
            key="overlay"
            aria-hidden
            onClick={props.onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed inset-0 z-50 bg-black/25 supports-backdrop-filter:backdrop-blur-xs dark:bg-black/60"
          />
        )}
        {note && <NotePanel key="note" {...props} note={note} />}
      </AnimatePresence>
    </div>,
    document.body,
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
          className="h-11 gap-2 rounded-full pr-5 pl-4 text-[0.9375rem] transition-[background-color,scale] duration-200 hover:bg-primary/85 active:scale-[0.97]"
        >
          <HugeiconsIcon
            icon={PlusSignIcon}
            strokeWidth={2}
            className="size-[18px]"
          />
          New note
        </Button>
      </header>

      <SortableList
        ids={list.map((note) => note.id)}
        onReorder={notes.reorder}
        grid
      >
        <ul className="grid grid-cols-2 gap-5 sm:gap-7 md:grid-cols-3 xl:grid-cols-4">
          <li>
            <button
              type="button"
              onClick={() => create()}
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
            <SortableSticky
              key={note.id}
              note={note}
              now={now}
              shared={note.id !== notes.fresh}
              open={notes.current?.id === note.id}
              onOpen={() => open(note.id)}
            />
          ))}
        </ul>
      </SortableList>

      <NoteDialog
        note={notes.current}
        isDraft={notes.isDraft}
        saving={notes.saving}
        now={now}
        onChange={notes.update}
        onClose={close}
        onDelete={notes.remove}
      />
    </div>
  );
}

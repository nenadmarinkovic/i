"use client";

import {
  Cancel01Icon,
  Delete02Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { ConfirmDelete } from "@/components/confirm-delete";
import { MORPH, PRESS } from "@/components/motion";
import type { Note, SaveStatus } from "@/components/use-notes";
import {
  COLOR_NAMES,
  NOTE_COLORS,
  noteColor,
  type NoteColor,
} from "@/lib/note-colors";
import { joinNote, noteParts, noteTime, splitNote } from "@/lib/note-text";
import { useMounted } from "@/lib/use-now";
import { cn } from "@/lib/utils";

const LATE = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.25, delay: 0.12, ease: "easeOut" } },
  exit: { opacity: 0, transition: { duration: 0.06 } },
} as const;

const FOOT_BUTTON =
  "-mr-2 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm opacity-70 outline-none transition hover:bg-tint hover:opacity-100 focus-visible:ring-2 focus-visible:ring-current";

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

type DialogProps = {
  note: Note | null;
  isDraft: boolean;
  status: SaveStatus;
  onRetry: () => void;
  now: number;
  onChange: (patch: Partial<Pick<Note, "body" | "color">>) => void;
  onClose: () => void;
  onDelete: () => void;
};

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
  status,
  onRetry,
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
        exit={
          shared && hasSticky(note.id)
            ? { opacity: 0, transition: { duration: 0.12, ease: "easeIn" } }
            : fallback
        }
        transition={MORPH}
        style={{ borderRadius: 24 }}
        className={cn(
          "pointer-events-auto w-full max-w-xl overflow-hidden",
          NOTE_COLORS[color].note,
        )}
      >
        <motion.div layout transition={MORPH} className="flex flex-col">
          <motion.div
            {...LATE}
            className="flex items-center justify-between gap-4 px-6 pt-5 sm:px-8 sm:pt-6"
          >
            <Swatches
              value={color}
              onChange={(next) => onChange({ color: next })}
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex size-8 items-center justify-center rounded-full opacity-60 outline-none transition hover:bg-tint hover:opacity-100 focus-visible:ring-2 focus-visible:ring-current"
            >
              <HugeiconsIcon icon={Cancel01Icon} size={17} strokeWidth={2} />
            </button>
          </motion.div>
          {note && (
            <NoteFields
              key={note.id}
              id={shared ? note.id : null}
              body={note.body}
              onChange={onChange}
            />
          )}
          <motion.div
            {...LATE}
            className="flex items-center justify-between gap-4 px-6 pb-5 text-xs sm:px-8 sm:pb-6"
          >
            {status === "failed" && !isDraft ? (
              <span role="alert" className="flex items-center gap-2">
                <span className="opacity-80">Not saved</span>
                <button
                  type="button"
                  onClick={onRetry}
                  className="rounded-full underline underline-offset-2 opacity-80 outline-none hover:opacity-100 focus-visible:ring-2 focus-visible:ring-current"
                >
                  Retry
                </button>
              </span>
            ) : (
              <span className="opacity-60" suppressHydrationWarning>
                {isDraft
                  ? "New note"
                  : status === "saving"
                    ? "Saving…"
                    : `Saved · edited ${noteTime(note.updatedAt, now)}`}
              </span>
            )}
            {isDraft ? (
              <button type="button" onClick={onDelete} className={FOOT_BUTTON}>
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
                  <button type="button" className={FOOT_BUTTON}>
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
          </motion.div>
        </motion.div>
      </motion.div>
    </div>
  );
}

export function NoteDialog(props: DialogProps) {
  const client = useMounted();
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
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="fixed inset-0 z-50 bg-black/25 supports-backdrop-filter:backdrop-blur-xs dark:bg-black/60"
          />
        )}
        {note && <NotePanel key="note" {...props} note={note} />}
      </AnimatePresence>
    </div>,
    document.body,
  );
}

function NoteFields({
  id,
  body,
  onChange,
}: {
  id: string | null;
  body: string;
  onChange: (patch: { body: string }) => void;
}) {
  const textRef = useRef<HTMLTextAreaElement>(null);
  const { title, text } = splitNote(body);
  return (
    <div className="flex flex-col gap-2 px-6 pt-5 pb-5 sm:px-8">
      <motion.div
        layoutId={id ? `note-title-${id}` : undefined}
        layoutCrossfade={false}
        layout="position"
        transition={MORPH}
      >
      <input
        autoFocus={!title}
        value={title}
        onChange={(event) =>
          onChange({ body: joinNote(event.target.value, text) })
        }
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          textRef.current?.focus();
        }}
        maxLength={200}
        placeholder="Title"
        aria-label="Title"
        className="w-full bg-transparent text-[1.25rem] leading-snug font-medium outline-none placeholder:text-current placeholder:opacity-40"
      />
      </motion.div>
      <motion.div
        layoutId={id ? `note-body-${id}` : undefined}
        layoutCrossfade={false}
        layout="position"
        transition={MORPH}
      >
      <textarea
        ref={textRef}
        autoFocus={!!title}
        value={text}
        onChange={(event) =>
          onChange({ body: joinNote(title, event.target.value) })
        }
        maxLength={20_000}
        placeholder="Write anything…"
        aria-label="Note"
        className="field-sizing-content max-h-[60vh] min-h-72 w-full resize-none bg-transparent text-[1.0625rem] leading-relaxed font-normal outline-none placeholder:text-current placeholder:opacity-40"
      />
      </motion.div>
    </div>
  );
}

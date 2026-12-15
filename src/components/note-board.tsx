"use client";

import { Note01Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { MORPH, PRESS } from "@/components/motion";
import { NoteDialog } from "@/components/note-dialog";
import { AddButton, PageHeader } from "@/components/page-header";
import {
  Grip,
  SortableList,
  useSortableItem,
  useSorting,
} from "@/components/sortable";
import { useNotes, type Note } from "@/components/use-notes";
import { NOTE_COLORS, noteColor } from "@/lib/note-colors";
import { splitNote, noteTime } from "@/lib/note-text";
import { useNow } from "@/lib/use-now";
import { useShortcut } from "@/lib/use-shortcut";
import { cn } from "@/lib/utils";

export type { Note };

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
  const parts = splitNote(note.body);
  const title = parts.title.trim();
  const rest = parts.text.trim();
  const small = size === "small";
  const linked = shared && !sorting.active;
  const [lifted, setLifted] = useState(false);
  return (
    <motion.button
      type="button"
      {...drag?.props}
      layoutId={linked ? `note-${note.id}` : undefined}
      layoutCrossfade={false}
      onLayoutAnimationStart={() => setLifted(true)}
      onLayoutAnimationComplete={() => setLifted(false)}
      data-note-id={note.id}
      transition={MORPH}
      whileHover={{ y: -3, transition: PRESS }}
      whileTap={{ y: 1, scale: 0.97, transition: PRESS }}
      animate={
        drag?.dragging ? { scale: 1.04, rotate: -1.5 } : { scale: 1, rotate: 0 }
      }
      onClick={() => {
        if (!sorting.dropped()) onOpen();
      }}
      style={{ borderRadius: 18 }}
      className={cn(
        "group/sticky relative flex w-full flex-col overflow-hidden text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
        NOTE_COLORS[noteColor(note)][size === "large" ? "note" : "soft"],
        small ? "h-32" : "aspect-square",
        drag && "cursor-grab active:cursor-grabbing",
        lifted && "z-10",
        open && "invisible",
      )}
    >
      {drag && (
        <Grip
          className={cn(
            "pointer-events-none absolute opacity-60",
            size === "large"
              ? "top-2.5 right-2.5 size-3.5"
              : "top-2 right-2 size-3",
          )}
        />
      )}
      <motion.span
        layout={!sorting.active}
        transition={MORPH}
        className={cn(
          "flex flex-1 flex-col",
          small ? "gap-1.5 p-4" : "gap-3 p-5 sm:p-6",
        )}
      >
        {(title || !rest) && (
          <motion.span
            layoutId={linked ? `note-title-${note.id}` : undefined}
            layoutCrossfade={false}
            layout={sorting.active ? false : "position"}
            transition={MORPH}
            className={cn(
              "font-medium text-pretty wrap-break-word",
              small
                ? "line-clamp-1 text-sm leading-snug"
                : "line-clamp-2 text-[1.0625rem] leading-snug",
            )}
          >
            {title || "Untitled"}
          </motion.span>
        )}
        {rest && (
          <motion.span
            layoutId={linked ? `note-body-${note.id}` : undefined}
            layoutCrossfade={false}
            layout={sorting.active ? false : "position"}
            transition={MORPH}
            className={cn(
              "font-normal leading-relaxed whitespace-pre-line wrap-break-word",
              small ? "line-clamp-2 text-sm" : "line-clamp-8 text-[0.9375rem] opacity-85",
            )}
          >
            {rest}
          </motion.span>
        )}
        <span
          className={cn(
            "mt-auto tabular-nums opacity-55",
            small ? "pt-1.5 text-[0.6875rem]" : "text-xs",
          )}
          suppressHydrationWarning
        >
          {noteTime(note.updatedAt, now)}
        </span>
      </motion.span>
    </motion.button>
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
  const [mountedAt] = useState(() => Date.now());
  const now = useNow(60_000) ?? mountedAt;
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!initial && !fresh) return;
    const key = `${initial ?? ""}|${fresh}`;
    if (handled.current === key) return;
    handled.current = key;
    router.replace("/notes", { scroll: false });
    requestAnimationFrame(() => {
      if (fresh) create();
      else if (initial && items.some((n) => n.id === initial)) open(initial);
    });
  }, [initial, fresh, items, router, create, open]);

  useShortcut("n", () => create());

  return (
    <div className="flex flex-col gap-12 sm:gap-14">
      <PageHeader
        title="Notes"
        summary={
          list.length === 0
            ? "Nothing written yet"
            : `${list.length} ${list.length === 1 ? "note" : "notes"}, saved as you type`
        }
        action={<AddButton onClick={() => create()}>New note</AddButton>}
      />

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
              className="group/new flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-2xl bg-tint text-muted-foreground outline-none transition-colors duration-150 hover:bg-tint-strong hover:text-foreground focus-visible:bg-tint focus-visible:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <span className="flex size-11 items-center justify-center rounded-full bg-card shadow-[0_1px_2px_rgb(11_16_32/0.08)] transition-transform duration-200 ease-mac group-hover/new:scale-105 group-active/new:scale-95 dark:shadow-none">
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
        status={notes.status}
        onRetry={notes.retry}
        now={now}
        onChange={notes.update}
        onClose={close}
        onDelete={notes.remove}
      />
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { deleteNote, reorderNotes, saveNote } from "@/app/actions";
import { COLOR_NAMES, noteColor } from "@/lib/note-colors";
import { runAction } from "@/lib/run-action";

export type Note = {
  id: string;
  body: string;
  color: string | null;
  updatedAt: string;
};

export type SaveStatus = "saved" | "saving" | "failed";

type Change = { id: string; body: string; color: string | null };

const SAVE_MS = 600;

function merge(
  local: Note[],
  server: Note[],
  unsaved: ReadonlySet<string>,
  removed: ReadonlySet<string>,
) {
  const byId = new Map(local.map((note) => [note.id, note]));
  const known = new Set(server.map((note) => note.id));
  const added = local.filter(
    (note) => !known.has(note.id) && unsaved.has(note.id),
  );
  const kept = server
    .filter((note) => !removed.has(note.id))
    .map((note) =>
      unsaved.has(note.id) ? (byId.get(note.id) ?? note) : note,
    );
  return [...added, ...kept];
}

function sendOnUnload(change: Change) {
  try {
    void fetch("/api/notes/save", {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(change),
    });
  } catch {}
}

export function useNotes(items: Note[], { refreshOnClose = false } = {}) {
  const [notes, setNotes] = useState(items);
  const [seen, setSeen] = useState(items);
  const [unsaved, setUnsaved] = useState<ReadonlySet<string>>(new Set());
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Note | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef(new Map<string, Change>());
  const router = useRouter();

  if (items !== seen) {
    setSeen(items);
    setNotes(merge(notes, items, unsaved, removed));
  }

  const current = draft ?? notes.find((n) => n.id === openId) ?? null;

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const changes = [...pending.current.values()];
    if (changes.length === 0) return;
    setStatus("saving");
    void Promise.all(
      changes.map(async (next) => {
        const result = await runAction(() =>
          saveNote(next.id, next.body, next.color),
        );
        if (!result.ok) return false;
        if (pending.current.get(next.id) === next) {
          pending.current.delete(next.id);
          setUnsaved((ids) => {
            const rest = new Set(ids);
            rest.delete(next.id);
            return rest;
          });
        }
        return true;
      }),
    ).then((results) => {
      if (results.includes(false)) setStatus("failed");
      else if (pending.current.size === 0) setStatus("saved");
    });
  }, []);

  useEffect(() => {
    const onLeave = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      pending.current.forEach(sendOnUnload);
    };
    window.addEventListener("pagehide", onLeave);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("pagehide", onLeave);
      window.removeEventListener("beforeunload", onLeave);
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

  const first = notes[0];

  const create = useCallback(() => {
    flush();
    const color = first
      ? COLOR_NAMES[
          (COLOR_NAMES.indexOf(noteColor(first)) + 1) % COLOR_NAMES.length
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
  }, [flush, first]);

  const close = useCallback(() => {
    const changed = pending.current.size > 0;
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
    setUnsaved((ids) => (ids.has(updated.id) ? ids : new Set(ids).add(updated.id)));
    pending.current.set(updated.id, {
      id: updated.id,
      body: updated.body,
      color: updated.color,
    });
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
    void runAction(() => reorderNotes(ids));
  }

  function remove() {
    if (!current) return;
    pending.current.delete(current.id);
    const note = current;
    const wasDraft = draft !== null;
    setNotes((list) => list.filter((n) => n.id !== note.id));
    setDraft(null);
    setOpenId(null);
    if (pending.current.size === 0) setStatus("saved");
    if (wasDraft) return;
    setRemoved((ids) => new Set(ids).add(note.id));
    void runAction(() => deleteNote(note.id)).then((result) => {
      if (result.ok) return;
      setRemoved((ids) => {
        const rest = new Set(ids);
        rest.delete(note.id);
        return rest;
      });
      setNotes((list) =>
        list.some((n) => n.id === note.id) ? list : [note, ...list],
      );
    });
  }

  return {
    list: notes,
    current,
    isDraft: draft !== null,
    fresh,
    status,
    open,
    create,
    close,
    update,
    remove,
    reorder,
    retry: flush,
  };
}

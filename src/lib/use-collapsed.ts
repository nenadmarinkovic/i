"use client";

import { useCallback, useSyncExternalStore } from "react";

const KEY = "i:collapsed";
const EMPTY: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

let raw: string | null = null;
let parsed: ReadonlySet<string> = EMPTY;

function snapshot() {
  const next = localStorage.getItem(KEY);
  if (next !== raw) {
    raw = next;
    try {
      parsed = new Set(next ? (JSON.parse(next) as string[]) : []);
    } catch {
      parsed = EMPTY;
    }
  }
  return parsed;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  const onStorage = (event: StorageEvent) => event.key === KEY && onChange();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCollapsed(scope: string) {
  const all = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  const prefix = `${scope}:`;
  const collapsed = new Set(
    [...all].filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length)),
  );
  const update = useCallback(
    (keys: string[], open: string[]) => {
      const next = new Set(snapshot());
      for (const key of keys) {
        if (open.includes(key)) next.delete(prefix + key);
        else next.add(prefix + key);
      }
      localStorage.setItem(KEY, JSON.stringify([...next]));
      listeners.forEach((listener) => listener());
    },
    [prefix],
  );
  return [collapsed, update] as const;
}

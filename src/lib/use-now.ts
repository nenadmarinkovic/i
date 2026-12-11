"use client";

import { useSyncExternalStore } from "react";

type Clock = {
  subscribe: (onChange: () => void) => () => void;
  read: () => number;
};

const clocks = new Map<number, Clock>();

function makeClock(interval: number): Clock {
  let now = Date.now();
  let timer: ReturnType<typeof setInterval> | null = null;
  const listeners = new Set<() => void>();
  return {
    subscribe(onChange) {
      listeners.add(onChange);
      if (timer === null) {
        now = Date.now();
        timer = setInterval(() => {
          now = Date.now();
          listeners.forEach((listener) => listener());
        }, interval);
      }
      return () => {
        listeners.delete(onChange);
        if (listeners.size === 0 && timer !== null) {
          clearInterval(timer);
          timer = null;
        }
      };
    },
    read: () => now,
  };
}

function clock(interval: number) {
  let found = clocks.get(interval);
  if (!found) {
    found = makeClock(interval);
    clocks.set(interval, found);
  }
  return found;
}

const serverNow = () => null;

export function useNow(interval = 60_000): number | null {
  const { subscribe, read } = clock(interval);
  return useSyncExternalStore(subscribe, read, serverNow);
}

const noSubscribe = () => () => {};

export function useMounted() {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

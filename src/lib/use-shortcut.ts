"use client";

import { useEffect, useRef } from "react";

export function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

export function dialogOpen() {
  return document.querySelector("[role=dialog], [role=alertdialog]") !== null;
}

export function useShortcut(
  keys: string | RegExp,
  handler: (event: KeyboardEvent) => boolean | void,
  enabled = true,
) {
  const latest = useRef(handler);

  useEffect(() => {
    latest.current = handler;
  });

  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const hit =
        typeof keys === "string"
          ? event.key?.toLowerCase() === keys
          : keys.test(event.key ?? "");
      if (!hit || isTyping(event.target) || dialogOpen()) return;
      if (latest.current(event) === false) return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keys, enabled]);
}

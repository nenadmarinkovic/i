"use client";

import { useEffect, useState } from "react";

import { NOTICE_EVENT } from "@/lib/run-action";
import { cn } from "@/lib/utils";

const SHOW_MS = 5000;

export function ActionNotice() {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onNotice = (event: Event) => {
      const text = (event as CustomEvent<unknown>).detail;
      if (typeof text !== "string") return;
      setMessage(text);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setMessage(null), SHOW_MS);
    };
    window.addEventListener(NOTICE_EVENT, onNotice);
    return () => {
      window.removeEventListener(NOTICE_EVENT, onNotice);
      if (timer) clearTimeout(timer);
    };
  }, []);

  return (
    <p
      role="status"
      aria-live="polite"
      className={cn(
        "pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-sm text-background transition-[opacity,translate] duration-200 motion-reduce:transition-none",
        message ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0",
      )}
    >
      {message}
    </p>
  );
}

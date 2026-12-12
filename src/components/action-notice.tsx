"use client";

import { useEffect, useRef, useState } from "react";

import { NOTICE_EVENT, type NoticeAction } from "@/lib/run-action";
import { cn } from "@/lib/utils";

const SHOW_MS = 5000;
const ACTION_MS = 8000;

type Notice = { message: string; action?: NoticeAction };

export function ActionNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onNotice = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      const next: Notice | null =
        typeof detail === "string"
          ? { message: detail }
          : detail && typeof detail === "object" && "message" in detail && typeof detail.message === "string"
            ? (detail as Notice)
            : null;
      if (!next) return;
      setNotice(next);
      setVisible(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setVisible(false), next.action ? ACTION_MS : SHOW_MS);
    };
    window.addEventListener(NOTICE_EVENT, onNotice);
    return () => {
      window.removeEventListener(NOTICE_EVENT, onNotice);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const action = visible ? notice?.action : undefined;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-1 rounded-full bg-foreground py-2 text-sm text-background transition-[opacity,translate] duration-200 motion-reduce:transition-none",
        notice?.action ? "pr-1.5 pl-4 py-1.5" : "px-4",
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0",
        !action && "pointer-events-none",
      )}
    >
      <span>{notice?.message}</span>
      {notice?.action && (
        <button
          type="button"
          tabIndex={action ? 0 : -1}
          onClick={() => {
            if (!action) return;
            setVisible(false);
            action.run();
          }}
          className="ml-2 h-7 rounded-full px-3 font-medium text-background outline-none transition-colors hover:bg-background/15 focus-visible:bg-background/15"
        >
          {notice.action.label}
        </button>
      )}
    </div>
  );
}

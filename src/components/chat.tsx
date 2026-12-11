"use client";

import { Cancel01Icon, SparklesIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { useChatStream } from "@/lib/use-chat-stream";
import { cn } from "@/lib/utils";

const ChatPanel = dynamic(() => import("@/components/chat-panel"), {
  ssr: false,
});

const LAYERS =
  "[role=dialog]:not([data-chat]), [role=alertdialog], [role=menu], [role=listbox]";

function whenIdle(run: () => void) {
  if ("requestIdleCallback" in window) {
    const id = window.requestIdleCallback(run, { timeout: 3000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(run, 1500);
  return () => clearTimeout(id);
}

export function Chat() {
  const chat = useChatStream();
  const { send } = chat;
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  const show = useCallback(() => {
    setLoaded(true);
    setOpen(true);
  }, []);

  const close = useCallback((restore: boolean) => {
    setOpen(false);
    if (restore) toggleRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => whenIdle(() => setLoaded(true)), []);

  useEffect(() => {
    const onAsk = (event: Event) => {
      const question = (event as CustomEvent<unknown>).detail;
      show();
      if (typeof question === "string" && question.trim()) send(question);
    };
    window.addEventListener("i:ask", onAsk);
    return () => window.removeEventListener("i:ask", onAsk);
  }, [show, send]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector(LAYERS)) return;
      e.preventDefault();
      close(true);
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        panelRef.current?.contains(target) ||
        toggleRef.current?.contains(target)
      )
        return;
      close(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open, close]);

  return (
    <>
      <div
        aria-hidden
        className={cn(
          "fixed inset-0 z-40 bg-black/10 transition-opacity duration-300 supports-backdrop-filter:backdrop-blur-xs",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      {loaded && (
        <ChatPanel
          chat={chat}
          open={open}
          onClose={() => close(true)}
          panelRef={panelRef}
        />
      )}

      <Button
        ref={toggleRef}
        onClick={() => (open ? close(true) : show())}
        aria-expanded={open}
        aria-label={open ? "Close chat" : "Ask i"}
        title={open ? "Close" : "Ask i"}
        className={cn(
          "fixed right-4 bottom-4 z-40 size-12 touch-manipulation rounded-full p-0 sm:right-6 sm:bottom-6",
          "transition-[scale,opacity] duration-200 ease-out hover:bg-primary hover:opacity-90 active:scale-[0.97]",
          open && "max-sm:pointer-events-none max-sm:scale-90 max-sm:opacity-0",
        )}
      >
        <span className="relative size-5">
          <HugeiconsIcon
            icon={SparklesIcon}
            strokeWidth={1.75}
            className={cn(
              "absolute inset-0 size-5 transition-[opacity,rotate] duration-200",
              open ? "rotate-90 opacity-0" : "opacity-100",
            )}
          />
          <HugeiconsIcon
            icon={Cancel01Icon}
            strokeWidth={2}
            className={cn(
              "absolute inset-0 size-5 transition-[opacity,rotate] duration-200",
              open ? "opacity-100" : "-rotate-90 opacity-0",
            )}
          />
        </span>
      </Button>
    </>
  );
}

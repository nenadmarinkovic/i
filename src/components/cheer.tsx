"use client";

import { SparklesIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const CHEER_EVENT = "i:cheer";
const WAIT_MS = 900;

export function cheer(id: string) {
  window.dispatchEvent(new CustomEvent(CHEER_EVENT, { detail: id }));
}

export function CheerSlot({ children }: { children: ReactNode }) {
  const [line, setLine] = useState<{ key: number; text: string } | null>(null);
  const [visible, setVisible] = useState(false);
  const latest = useRef(0);

  useEffect(() => {
    let wait: ReturnType<typeof setTimeout> | null = null;
    let hide: ReturnType<typeof setTimeout> | null = null;

    const onCheer = (event: Event) => {
      const id = (event as CustomEvent<unknown>).detail;
      if (typeof id !== "string") return;
      const key = ++latest.current;
      if (wait) clearTimeout(wait);
      wait = setTimeout(async () => {
        try {
          const response = await fetch("/api/cheer", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ id }),
          });
          const data = (await response.json().catch(() => null)) as { text?: string | null } | null;
          if (key !== latest.current || !data?.text) return;
          setLine({ key, text: data.text });
          setVisible(true);
          if (hide) clearTimeout(hide);
          hide = setTimeout(() => setVisible(false), 7000 + data.text.length * 60);
        } catch {}
      }, WAIT_MS);
    };

    window.addEventListener(CHEER_EVENT, onCheer);
    return () => {
      window.removeEventListener(CHEER_EVENT, onCheer);
      if (wait) clearTimeout(wait);
      if (hide) clearTimeout(hide);
    };
  }, []);

  const words = line?.text.split(/\s+/) ?? [];

  return (
    <div className="grid [&>*]:col-start-1 [&>*]:row-start-1">
      <div
        aria-hidden={visible || undefined}
        className={cn(
          "flex flex-col transition-[opacity,filter,translate] duration-500 ease-out motion-reduce:transition-none",
          visible ? "pointer-events-none -translate-y-1 opacity-0 blur-[2px]" : "translate-y-0 opacity-100 blur-0",
        )}
      >
        {children}
      </div>
      <p
        role="status"
        aria-live="polite"
        className={cn(
          "max-w-2xl self-start text-[1.0625rem] leading-relaxed text-pretty text-foreground transition-[opacity,filter] duration-500 ease-out motion-reduce:transition-none",
          visible ? "opacity-100 blur-0" : "pointer-events-none opacity-0 blur-[2px]",
        )}
      >
        {line && (
          <span key={line.key}>
            <span className="sr-only">{line.text}</span>
            <HugeiconsIcon
              icon={SparklesIcon}
              size={18}
              strokeWidth={1.75}
              aria-hidden
              className="mr-2 inline-block -translate-y-px align-middle text-positive-ink animate-[celebrate-pop_600ms_cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:animate-none"
            />
            <span aria-hidden>
              {words.map((word, i) => (
                <span
                  key={i}
                  className="inline-block animate-in fade-in slide-in-from-bottom-1 blur-in-sm duration-500 motion-reduce:animate-none"
                  style={{ animationDelay: `${200 + i * 55}ms`, animationFillMode: "both" }}
                >
                  {word}
                  {i < words.length - 1 ? " " : ""}
                </span>
              ))}
            </span>
          </span>
        )}
      </p>
    </div>
  );
}

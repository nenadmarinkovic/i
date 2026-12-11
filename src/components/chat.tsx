"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import Markdown from "react-markdown";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowUp02Icon,
  Cancel01Icon,
  PencilEdit02Icon,
  SparklesIcon,
  StopIcon,
} from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type Message = { role: "user" | "assistant"; content: string };
type ChatEvent =
  | { type: "text"; text: string }
  | { type: "status"; text: string }
  | { type: "changed" }
  | { type: "error"; text: string }
  | { type: "done" };

const SUGGESTIONS = [
  "What's on my plate today?",
  "How was my focus this week?",
  "Start focus for 50 min",
];

export function Chat() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const update = (fn: (prev: Message[]) => Message[]) => setMessages(fn);
  const sendRef = useRef<(text: string) => void>(() => {});

  useEffect(() => {
    sendRef.current = send;
  });

  useEffect(() => {
    const onAsk = (event: Event) => {
      const question = (event as CustomEvent<string>).detail;
      setOpen(true);
      if (typeof question === "string" && question.trim())
        sendRef.current(question);
    };
    window.addEventListener("i:ask", onAsk);
    return () => window.removeEventListener("i:ask", onAsk);
  }, []);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus({ preventScroll: true });
    const onKey = (e: globalThis.KeyboardEvent) =>
      e.key === "Escape" && setOpen(false);
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        panelRef.current?.contains(target) ||
        toggleRef.current?.contains(target)
      )
        return;
      setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, status]);

  const hasMessages = messages.length > 0;
  useEffect(() => {
    const el = scrollRef.current;
    const content = el?.firstElementChild;
    if (!el || !content) return;
    let pinned = true;
    const onScroll = () => {
      pinned = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    };
    const observer = new ResizeObserver(() => {
      if (pinned) el.scrollTop = el.scrollHeight;
    });
    el.addEventListener("scroll", onScroll, { passive: true });
    observer.observe(content);
    return () => {
      el.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [hasMessages]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;

    const history: Message[] = [
      ...messages,
      { role: "user", content: question },
    ];
    update(() => [...history, { role: "assistant", content: "" }]);
    setInput("");
    setError(null);
    setStatus(null);
    setBusy(true);

    const abort = new AbortController();
    abortRef.current = abort;
    let changed = false;

    const append = (chunk: string) =>
      update((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        next[next.length - 1] = { ...last, content: last.content + chunk };
        return next;
      });

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history.slice(-20),
        }),
        signal: abort.signal,
      });
      if (!response.ok || !response.body)
        throw new Error("The request failed.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as ChatEvent;
          if (event.type === "text") {
            setStatus(null);
            append(event.text);
          } else if (event.type === "status") setStatus(event.text);
          else if (event.type === "changed") changed = true;
          else if (event.type === "error") setError(event.text);
        }
      }
    } catch (e) {
      if (!abort.signal.aborted)
        setError(e instanceof Error ? e.message : "The request failed.");
    } finally {
      setBusy(false);
      setStatus(null);
      abortRef.current = null;
      if (changed) router.refresh();
      update((prev) =>
        prev.at(-1)?.role === "assistant" && !prev.at(-1)?.content
          ? prev.slice(0, -1)
          : prev,
      );
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(input);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(input);
    }
  }

  function reset() {
    abortRef.current?.abort();
    update(() => []);
    setError(null);
    setStatus(null);
    inputRef.current?.focus();
  }

  const last = messages.at(-1);
  const thinking = busy && last?.role === "assistant" && !last.content;

  return (
    <>
      <div
        aria-hidden
        className={cn(
          "fixed inset-0 z-40 bg-black/10 transition-opacity duration-300 supports-backdrop-filter:backdrop-blur-xs",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <div
        ref={panelRef}
        role={open ? "dialog" : undefined}
        aria-label="Ask i"
        aria-hidden={!open}
        inert={!open}
        className={cn(
          "fixed z-50 flex flex-col overflow-hidden bg-popover text-popover-foreground",
          "inset-x-0 bottom-0 h-[min(36rem,85svh)] rounded-t-2xl",
          "sm:inset-x-auto sm:right-6 sm:bottom-22 sm:h-[min(34rem,calc(100svh-8rem))] sm:w-92 sm:rounded-2xl",
          "origin-bottom transition-[opacity,translate,scale] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] sm:origin-bottom-right",
          open
            ? "translate-y-0 opacity-100 sm:scale-100"
            : "pointer-events-none translate-y-full opacity-0 sm:translate-y-3 sm:scale-95",
        )}
      >
        <header className="flex h-14 shrink-0 items-center gap-1 pr-2 pl-4">
          <div className="min-w-0 flex-1">
            <p className="font-sans text-sm leading-tight font-medium">Ask i</p>
            <p className="truncate font-sans text-xs leading-tight text-muted-foreground">
              Ask, or add and change tasks
            </p>
          </div>
          {messages.length > 0 && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={reset}
              aria-label="New chat"
              title="New chat"
              className="text-muted-foreground"
            >
              <HugeiconsIcon icon={PencilEdit02Icon} strokeWidth={1.75} />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setOpen(false)}
            aria-label="Close"
            title="Close"
            className="text-muted-foreground"
          >
            <HugeiconsIcon icon={Cancel01Icon} strokeWidth={1.75} />
          </Button>
        </header>

        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto overscroll-contain px-4 py-4"
        >
          {messages.length === 0 ? (
            <div className="flex h-full flex-col justify-end gap-3">
              <p className="animate-in font-sans text-sm text-muted-foreground duration-300 fade-in">
                Short answers from your own i data. It can also add tasks and notes, tick things off and start focus.
              </p>
              <ul className="flex flex-col items-start gap-1.5">
                {SUGGESTIONS.map((s, i) => (
                  <li
                    key={s}
                    className="animate-in fill-mode-both duration-300 fade-in slide-in-from-bottom-1"
                    style={{ animationDelay: `${60 + i * 50}ms` }}
                  >
                    <Button
                      variant={i === 0 ? "default" : "ghost"}
                      size="sm"
                      onClick={() => send(s)}
                      className={cn(
                        "h-8 rounded-full px-3.5 text-[0.8125rem]",
                        i > 0 &&
                          "bg-muted/60 font-normal text-muted-foreground hover:bg-muted dark:bg-white/7 dark:hover:bg-white/12",
                      )}
                    >
                      {i === 0 && (
                        <HugeiconsIcon
                          icon={SparklesIcon}
                          data-icon="inline-start"
                          strokeWidth={1.75}
                        />
                      )}
                      {s}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {messages.map((m, i) =>
                m.role === "user" ? (
                  <p
                    key={i}
                    className="max-w-[85%] animate-in self-end rounded-2xl rounded-br-md bg-muted px-3.5 dark:bg-white/8 py-2 font-sans text-sm leading-snug whitespace-pre-wrap duration-200 fade-in slide-in-from-bottom-1"
                  >
                    {m.content}
                  </p>
                ) : m.content ? (
                  <Answer key={i} text={m.content} />
                ) : null,
              )}
              {(thinking || status) && (
                <Typing label={status} writing={thinking} />
              )}
              {error && (
                <p className="animate-in font-sans text-sm text-destructive fade-in">
                  {error}
                </p>
              )}
            </div>
          )}
        </div>

        <form onSubmit={onSubmit} className="shrink-0 p-3 pt-0">
          <div className="flex items-end gap-2 rounded-xl bg-muted/60 p-1.5 pl-3 transition-colors focus-within:bg-muted dark:bg-white/7 dark:focus-within:bg-white/10">
            <Textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              rows={1}
              placeholder="Ask or tell i…"
              className="max-h-32 min-h-8 flex-1 resize-none rounded-none border-0 bg-transparent px-0 py-1.5 text-sm shadow-none focus-visible:ring-0 md:text-sm dark:bg-transparent"
            />
            {busy ? (
              <Button
                type="button"
                size="icon-sm"
                onClick={() => abortRef.current?.abort()}
                aria-label="Stop"
                className="rounded-lg"
              >
                <HugeiconsIcon icon={StopIcon} strokeWidth={2} />
              </Button>
            ) : (
              <Button
                type="submit"
                size="icon-sm"
                disabled={!input.trim()}
                aria-label="Send"
                className="rounded-lg disabled:opacity-25"
              >
                <HugeiconsIcon icon={ArrowUp02Icon} strokeWidth={2.25} />
              </Button>
            )}
          </div>
        </form>
      </div>

      <Button
        ref={toggleRef}
        onClick={() => setOpen((v) => !v)}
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

const MARKDOWN_COMPONENTS = {
  a: ({ href, children }: { href?: string; children?: ReactNode }) => (
    <a href={href} target="_blank" rel="noopener">
      {children}
    </a>
  ),
  img: () => null,
};

function Answer({ text }: { text: string }) {
  return (
    <div className="chat-prose">
      <Markdown components={MARKDOWN_COMPONENTS}>{text}</Markdown>
    </div>
  );
}

function Typing({
  label,
  writing,
}: {
  label: string | null;
  writing: boolean;
}) {
  const text = (label ?? "Thinking").replace(/…$/, "");
  return (
    <div
      className="flex animate-in flex-col gap-3 duration-500 fade-in"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2 font-sans text-sm">
        <Spinner size={15} className="text-foreground/70" />
        <span className="shimmer-text">{text}…</span>
      </div>
      {writing && (
        <div aria-hidden className="flex flex-col gap-2.5">
          {["w-full", "w-5/6", "w-2/3"].map((width, i) => (
            <Skeleton
              key={width}
              className={cn("skeleton-write h-3.5", width)}
              style={{ animationDelay: `${i * 0.35}s` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

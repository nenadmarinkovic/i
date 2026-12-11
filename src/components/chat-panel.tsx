"use client";

import {
  ArrowUp02Icon,
  Cancel01Icon,
  PencilEdit02Icon,
  SparklesIcon,
  StopIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import Markdown from "react-markdown";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import type { useChatStream } from "@/lib/use-chat-stream";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  "What should I do next?",
  "What's still overdue?",
  "Did I focus more than I scrolled today?",
];

export default function ChatPanel({
  chat,
  open,
  onClose,
  panelRef,
}: {
  chat: ReturnType<typeof useChatStream>;
  open: boolean;
  onClose: () => void;
  panelRef: RefObject<HTMLDivElement | null>;
}) {
  const { messages, busy, status, error, send, stop, reset } = chat;
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus({ preventScroll: true });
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

  function submit(text: string) {
    if (!text.trim()) return;
    send(text);
    setInput("");
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    submit(input);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit(input);
    }
  }

  const last = messages.at(-1);
  const thinking = busy && last?.role === "assistant" && !last.content;

  return (
      <div
        ref={panelRef}
        role={open ? "dialog" : undefined}
        data-chat
        aria-label="Ask"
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
            <p className="font-sans text-sm leading-tight font-medium">Ask</p>
            <p className="truncate font-sans text-xs leading-tight text-muted-foreground">
              Ask, or add and change tasks
            </p>
          </div>
          {messages.length > 0 && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                reset();
                inputRef.current?.focus();
              }}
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
            onClick={onClose}
            aria-label="Close"
            title="Close"
            className="text-muted-foreground"
          >
            <HugeiconsIcon icon={Cancel01Icon} strokeWidth={1.75} />
          </Button>
        </header>

        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto scrollbar-stable overscroll-contain px-4 py-4"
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
                      onClick={() => submit(s)}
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
              placeholder="Ask anything…"
              className="max-h-32 min-h-8 flex-1 resize-none rounded-none border-0 bg-transparent px-0 py-1.5 text-sm shadow-none focus-visible:ring-0 md:text-sm dark:bg-transparent"
            />
            {busy ? (
              <Button
                type="button"
                size="icon-sm"
                onClick={stop}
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

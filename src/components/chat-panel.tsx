"use client";

import {
  AiMagicIcon,
  ArrowUp02Icon,
  Cancel01Icon,
  Clock01Icon,
  CheckListIcon,
  PencilEdit02Icon,
  StopIcon,
  Target02Icon,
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
import { Kbd } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import type { useChatStream } from "@/lib/use-chat-stream";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  { text: "What should I do next?", icon: CheckListIcon },
  { text: "What's still overdue?", icon: Clock01Icon },
  { text: "Did I focus more than I scrolled today?", icon: Target02Icon },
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
        "fixed z-50 flex flex-col overflow-hidden bg-popover text-popover-foreground shadow-[0_24px_64px_-24px_rgb(11_16_32/0.35)] ring-1 ring-foreground/6 dark:shadow-[0_24px_64px_-16px_rgb(0_0_0/0.7)] dark:ring-foreground/8",
        "inset-x-0 bottom-0 h-[min(38rem,85svh)] rounded-t-3xl",
        "sm:inset-x-auto sm:right-6 sm:bottom-22 sm:h-[min(36rem,calc(100svh-8rem))] sm:w-104 sm:rounded-3xl",
        "origin-bottom transition-[opacity,translate,scale] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] sm:origin-bottom-right",
        open
          ? "translate-y-0 opacity-100 sm:scale-100"
          : "pointer-events-none translate-y-full opacity-0 sm:translate-y-3 sm:scale-95",
      )}
    >
      <header className="flex h-15 shrink-0 items-center gap-1 bg-muted/40 pr-3 pl-5.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <HugeiconsIcon icon={AiMagicIcon} size={18} strokeWidth={1.75} className="shrink-0 text-live-ink" />
          <p className="text-[0.9375rem] font-medium">Ask</p>
          <p className="truncate text-[0.8125rem] text-faint">Ask about your day, or tell it what to do</p>
        </div>
        {hasMessages && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              reset();
              inputRef.current?.focus();
            }}
            aria-label="New chat"
            title="New chat"
            className="rounded-lg text-muted-foreground hover:bg-background dark:hover:bg-card"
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
          className="rounded-lg text-muted-foreground hover:bg-background dark:hover:bg-card"
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={1.75} />
        </Button>
      </header>

      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto scrollbar-stable overscroll-contain bg-muted/40 px-3 pb-3"
      >
        {hasMessages ? (
          <div className="flex flex-col gap-4 px-3 pt-1 pb-2">
            {messages.map((m, i) =>
              m.role === "user" ? (
                <p
                  key={i}
                  className="max-w-[85%] animate-in self-end rounded-2xl rounded-br-md bg-background px-3.5 py-2 text-[0.9375rem] leading-snug whitespace-pre-wrap duration-200 fade-in slide-in-from-bottom-1 dark:bg-card"
                >
                  {m.content}
                </p>
              ) : m.content ? (
                <Answer key={i} text={m.content} />
              ) : null,
            )}
            {(thinking || status) && <Typing label={status} writing={thinking} />}
            {error && (
              <p className="animate-in text-[0.9375rem] text-destructive fade-in">{error}</p>
            )}
          </div>
        ) : (
          <div className="flex h-full flex-col justify-end gap-5">
            <div className="flex animate-in flex-col gap-1.5 px-2.5 duration-300 fade-in">
              <h2 className="text-[1.375rem] leading-tight font-medium tracking-[-0.02em]">How can I help?</h2>
            </div>
            <ul className="flex flex-col">
              {SUGGESTIONS.map((suggestion, i) => (
                <li
                  key={suggestion.text}
                  className="animate-in fill-mode-both duration-300 fade-in slide-in-from-bottom-1"
                  style={{ animationDelay: `${40 + i * 40}ms` }}
                >
                  <button
                    type="button"
                    onClick={() => submit(suggestion.text)}
                    className="group/suggest flex h-12 w-full items-center gap-3.5 rounded-xl px-2.5 text-left text-[0.9375rem] outline-none transition-colors duration-150 hover:bg-foreground/7 focus-visible:bg-foreground/7 dark:hover:bg-foreground/9 dark:focus-visible:bg-foreground/9"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center text-muted-foreground transition-colors group-hover/suggest:text-foreground group-focus-visible/suggest:text-foreground">
                      <HugeiconsIcon icon={suggestion.icon} size={18} strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{suggestion.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <form onSubmit={onSubmit} className="flex shrink-0 items-end gap-3 pr-4 pl-5.5">
        <Textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          rows={1}
          placeholder="Ask anything"
          aria-label="Message"
          className="max-h-40 min-h-16 flex-1 resize-none rounded-none border-0 bg-transparent px-0 py-[1.1875rem] text-[1.0625rem] leading-snug shadow-none placeholder:text-faint focus-visible:ring-0 md:text-[1.0625rem] dark:bg-transparent"
        />
        <div className="mb-3.5 flex h-9 shrink-0 items-center">
          {busy ? (
            <Button
              type="button"
              size="icon"
              onClick={stop}
              aria-label="Stop"
              className="size-9 rounded-full transition-[background-color,scale] hover:bg-primary/85 active:scale-[0.94]"
            >
              <HugeiconsIcon icon={StopIcon} strokeWidth={2} />
            </Button>
          ) : input.trim() ? (
            <Button
              type="submit"
              size="icon"
              aria-label="Send"
              className="size-9 animate-in rounded-full transition-[background-color,scale] duration-150 zoom-in-90 fade-in hover:bg-primary/85 active:scale-[0.94]"
            >
              <HugeiconsIcon icon={ArrowUp02Icon} strokeWidth={2.25} />
            </Button>
          ) : (
            <Kbd className="max-sm:hidden">Esc</Kbd>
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
      <div className="flex items-center gap-2 text-[0.9375rem]">
        <Spinner size={15} className="text-muted-foreground" />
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

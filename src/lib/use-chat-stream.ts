"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { toLogin } from "@/lib/run-action";

export type Message = { role: "user" | "assistant"; content: string };

type ChatEvent =
  | { type: "text"; text: string }
  | { type: "status"; text: string }
  | { type: "changed" }
  | { type: "error"; text: string }
  | { type: "done" };

const FAILED = "The request failed.";

async function failure(response: Response) {
  const data = (await response.json().catch(() => null)) as {
    error?: unknown;
  } | null;
  return typeof data?.error === "string" ? data.error : FAILED;
}

async function readEvents(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: ChatEvent) => void,
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (line.trim()) onEvent(JSON.parse(line) as ChatEvent);
    }
  }
}

export function useChatStream() {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const queue = useRef<string[]>([]);
  const sendRef = useRef<(text: string) => void>(() => {});

  async function send(text: string) {
    const question = text.trim();
    if (!question) return;
    if (busyRef.current) {
      queue.current.push(question);
      return;
    }

    const history: Message[] = [
      ...messages,
      { role: "user", content: question },
    ];
    setMessages([...history, { role: "assistant", content: "" }]);
    setError(null);
    setStatus(null);
    setBusy(true);
    busyRef.current = true;

    const abort = new AbortController();
    abortRef.current = abort;
    let changed = false;

    const append = (chunk: string) =>
      setMessages((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        next[next.length - 1] = { ...last, content: last.content + chunk };
        return next;
      });

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.slice(-20) }),
        signal: abort.signal,
      });
      if (response.status === 401) {
        toLogin();
        return;
      }
      if (!response.ok || !response.body)
        throw new Error(await failure(response));

      await readEvents(response.body, (event) => {
        if (event.type === "text") {
          setStatus(null);
          append(event.text);
        } else if (event.type === "status") setStatus(event.text);
        else if (event.type === "changed") changed = true;
        else if (event.type === "error") setError(event.text);
      });
    } catch (e) {
      if (!abort.signal.aborted)
        setError(e instanceof Error ? e.message : FAILED);
    } finally {
      busyRef.current = false;
      setBusy(false);
      setStatus(null);
      abortRef.current = null;
      if (changed) router.refresh();
      setMessages((prev) =>
        prev.at(-1)?.role === "assistant" && !prev.at(-1)?.content
          ? prev.slice(0, -1)
          : prev,
      );
    }
  }

  useEffect(() => {
    sendRef.current = send;
  });

  useEffect(() => {
    if (busy) return;
    const next = queue.current.shift();
    if (next) sendRef.current(next);
  }, [busy]);

  const ask = useCallback((text: string) => sendRef.current(text), []);

  function stop() {
    abortRef.current?.abort();
  }

  function reset() {
    queue.current = [];
    abortRef.current?.abort();
    setMessages([]);
    setError(null);
    setStatus(null);
  }

  return {
    messages,
    busy,
    status,
    error,
    send: ask,
    stop,
    reset,
  };
}

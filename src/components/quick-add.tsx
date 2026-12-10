"use client";

import {
  Clock01Icon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useState, useTransition, type FormEvent } from "react";

import { addReminder, addTodo } from "@/app/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { localDay } from "@/lib/dates";
import { parseWhen, whenLabel } from "@/lib/when";

type Kind = "todo" | "reminder";

const SHORTCUT: Record<Kind, string> = { todo: "n", reminder: "r" };

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

export function QuickAdd({ kind }: { kind: Kind }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== SHORTCUT[kind]) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTyping(event.target) || document.querySelector("[role=dialog]"))
        return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [kind]);

  function show(value: boolean) {
    if (!value) setText("");
    setOpen(value);
  }

  const trimmed = text.trim();
  const when =
    kind === "reminder" && trimmed ? parseWhen(trimmed, new Date()) : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!trimmed || pending) return;
    const id = crypto.randomUUID();
    startTransition(async () => {
      if (kind === "todo") {
        await addTodo(id, trimmed);
      } else {
        const now = new Date();
        const parsed = parseWhen(trimmed, now);
        await addReminder(
          id,
          parsed.text || trimmed,
          parsed.day ?? localDay(now),
          parsed.time,
        );
      }
      setText("");
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={show}>
      <Button
        size="lg"
        onClick={() => show(true)}
        className="h-11 gap-2.5 rounded-full pr-2 pl-2 max-sm:pr-4 text-[0.9375rem] transition-colors duration-200 hover:bg-primary/85"
      >
        <span className="flex size-7 items-center justify-center rounded-full bg-primary-foreground/15">
          <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2.25} className="size-4" />
        </span>
        {kind === "todo" ? "New todo" : "New reminder"}
        <Kbd className="ml-0.5 h-6 min-w-6 rounded-full bg-primary-foreground/12 text-primary-foreground/70 max-sm:hidden">
          {SHORTCUT[kind].toUpperCase()}
        </Kbd>
      </Button>
      <DialogContent className="gap-5 p-5 sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>
            {kind === "todo" ? "New todo" : "New reminder"}
          </DialogTitle>
        </DialogHeader>
        <DialogDescription className="sr-only">
          Add a todo for today or a reminder with a time.
        </DialogDescription>

        <form id="quick-add" onSubmit={submit} className="flex flex-col gap-3">
          <Input
            autoFocus
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={
              kind === "todo"
                ? "What needs doing today?"
                : "Call the bank fri 10:00"
            }
            maxLength={300}
            aria-label={kind === "todo" ? "Todo" : "Reminder"}
            className="h-11 rounded-xl px-3.5 text-base md:text-base"
          />
          {kind === "reminder" && (
            <p className="flex h-5 items-center gap-2 px-1 text-sm text-muted-foreground">
              <HugeiconsIcon
                icon={Clock01Icon}
                size={14}
                strokeWidth={1.75}
                className="text-faint"
              />
              {when && (when.day || when.time) ? (
                <span className="font-medium text-foreground">
                  {whenLabel(
                    when.day ?? localDay(new Date()),
                    when.time,
                    localDay(new Date()),
                  )}
                </span>
              ) : (
                <span>
                  Today
                  <span className="text-faint">
                    {" "}
                    · try “at 15:00”, “fri”, “in 2h” or “24.12”
                  </span>
                </span>
              )}
            </p>
          )}
        </form>

        <DialogFooter className="-mx-5 -mb-5 items-center p-3 px-5 sm:justify-between">
          <p className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
            <Kbd>Esc</Kbd> to close
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => show(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="quick-add"
              disabled={!trimmed || pending}
            >
              {kind === "todo" ? "Add todo" : "Add reminder"}
              <Kbd className="h-4.5 bg-primary-foreground/15 text-primary-foreground/80">
                ↵
              </Kbd>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

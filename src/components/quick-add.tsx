"use client";

import { AlarmClockIcon, CheckListIcon, CheckmarkCircle02Icon, Idea01Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";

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
import { DateField, PriorityField, RepeatField, TimeField } from "@/components/item-fields";
import { Kbd } from "@/components/ui/kbd";
import { localDay } from "@/lib/dates";
import { parsePriority, type Priority } from "@/lib/priority";
import { parseWhen, type Repeat } from "@/lib/when";

type Kind = "todo" | "reminder";

const SHORTCUT: Record<Kind, string> = { todo: "n", reminder: "r" };

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

export function QuickAdd({ kind, compact = false }: { kind: Kind; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [day, setDay] = useState<string | null | undefined>(undefined);
  const [time, setTime] = useState<string | null | undefined>(undefined);
  const [repeat, setRepeat] = useState<Repeat | null | undefined>(undefined);
  const [priority, setPriority] = useState<Priority | undefined>(undefined);
  const [added, setAdded] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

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

  function reset() {
    setText("");
    setDay(undefined);
    setTime(undefined);
    setRepeat(undefined);
    setPriority(undefined);
  }

  function show(value: boolean) {
    if (!value) {
      reset();
      setAdded(null);
    }
    setOpen(value);
  }

  const now = new Date();
  const today = localDay(now);
  const reminder = kind === "reminder";
  const flagged = parsePriority(text);
  const when = parseWhen(flagged.text, now);
  const useWhen = reminder || when.time === null;
  const parsedText = useWhen ? when.text : flagged.text;
  const trimmed = (parsedText || text).trim();

  const values = {
    day: day !== undefined ? day : useWhen && when.day ? when.day : reminder ? today : null,
    time: time !== undefined ? time : reminder ? when.time : null,
    repeat: repeat !== undefined ? repeat : reminder ? when.repeat : null,
    priority: priority ?? flagged.priority ?? 0,
  };

  function submit(again: boolean) {
    if (!trimmed || pending) return;
    const id = crypto.randomUUID();
    const label = trimmed;
    startTransition(async () => {
      if (reminder) {
        await addReminder(id, label, values.day ?? today, values.time, values.repeat, values.priority);
      } else {
        await addTodo(id, label, values.day, values.priority);
      }
      reset();
      if (again) {
        setAdded(label);
        inputRef.current?.focus();
      } else {
        setOpen(false);
        setAdded(null);
      }
    });
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    submit(false);
  }

  return (
    <Dialog open={open} onOpenChange={show}>
      {compact ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => show(true)}
          aria-label={kind === "todo" ? "New todo" : "New reminder"}
          className="-my-1 -mr-2 gap-1.5 rounded-full text-muted-foreground hover:text-foreground"
        >
          <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} className="size-4" />
          Add
          <Kbd className="h-5 min-w-5 rounded-full max-sm:hidden">{SHORTCUT[kind].toUpperCase()}</Kbd>
        </Button>
      ) : (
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
      )}
      <DialogContent className="gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-xl" showCloseButton={false}>
        <DialogHeader className="flex-row items-center gap-3.5 px-7 pt-7 pb-0 text-left">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-muted text-foreground">
            <HugeiconsIcon icon={reminder ? AlarmClockIcon : CheckListIcon} size={22} strokeWidth={1.75} />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <DialogTitle className="text-base font-medium">{reminder ? "New reminder" : "New todo"}</DialogTitle>
            <DialogDescription className="text-sm">
              {reminder ? "Your Mac and the bell will remind you." : "Something to get done, with an optional due date."}
            </DialogDescription>
          </div>
        </DialogHeader>

        <form id="quick-add" onSubmit={onSubmit} className="flex flex-col gap-6 px-7 pt-7 pb-6">
          <input
            ref={inputRef}
            autoFocus
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setAdded(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.shiftKey || event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                submit(true);
              }
            }}
            placeholder={reminder ? "Call the bank fri 10:00" : "What needs doing?"}
            maxLength={300}
            aria-label={reminder ? "Reminder" : "Todo"}
            className="w-full bg-transparent font-display text-[1.75rem] leading-tight tracking-tight outline-none placeholder:text-faint"
          />
          <div className="flex flex-wrap items-center gap-2">
            <DateField value={values.day} onChange={setDay} today={today} optional={!reminder} />
            {reminder && <TimeField value={values.time} onChange={setTime} />}
            {reminder && <RepeatField value={values.repeat} onChange={setRepeat} day={values.day ?? today} />}
            <PriorityField value={values.priority} onChange={setPriority} />
          </div>
          <p className="flex min-h-5 items-center gap-2 text-sm text-muted-foreground">
            {added ? (
              <>
                <HugeiconsIcon icon={CheckmarkCircle02Icon} size={16} strokeWidth={1.75} className="shrink-0 text-signal" />
                <span className="text-foreground">Added “{added}”</span>
              </>
            ) : (
              <>
                <HugeiconsIcon icon={Idea01Icon} size={16} strokeWidth={1.75} className="shrink-0 text-faint" />
                {reminder ? "Or type it: “every mon 9:00”, “in 2h”, “24.12”, “!high”" : "Or type it: “fri”, “tomorrow”, “!high”"}
              </>
            )}
          </p>
        </form>

        <DialogFooter className="m-0 flex-row items-center justify-between rounded-none border-0 bg-muted/50 px-7 py-4 sm:justify-between">
          <p className="hidden items-center gap-4 text-xs text-muted-foreground sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <Kbd>⇧↵</Kbd> Add another
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Kbd>Esc</Kbd> Close
            </span>
          </p>
          <div className="ml-auto flex gap-2">
            <Button variant="ghost" size="lg" className="rounded-full" onClick={() => show(false)}>
              Cancel
            </Button>
            <Button type="submit" form="quick-add" size="lg" className="rounded-full pr-2.5" disabled={!trimmed || pending}>
              {reminder ? "Add reminder" : "Add todo"}
              <Kbd className="h-5 bg-primary-foreground/15 text-primary-foreground/80">↵</Kbd>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

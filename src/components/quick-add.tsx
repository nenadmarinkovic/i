"use client";

import { ArrowTurnBackwardIcon, CheckmarkCircle02Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";

import { addTask } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DateField, PriorityChip, ProjectField, RepeatField, TimeField } from "@/components/item-fields";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { localDay } from "@/lib/dates";
import { parsePriority, type Priority } from "@/lib/priority";
import { parseProject } from "@/lib/project";
import { parseWhen, type Repeat } from "@/lib/when";

const SHORTCUT = "n";

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

export function QuickAdd({ compact = false, projects = [] }: { compact?: boolean; projects?: string[] }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [day, setDay] = useState<string | null | undefined>(undefined);
  const [time, setTime] = useState<string | null | undefined>(undefined);
  const [repeat, setRepeat] = useState<Repeat | null | undefined>(undefined);
  const [priority, setPriority] = useState<Priority | undefined>(undefined);
  const [project, setProject] = useState<string | null | undefined>(undefined);
  const [added, setAdded] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== SHORTCUT) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTyping(event.target) || document.querySelector("[role=dialog]"))
        return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function reset() {
    setText("");
    setDay(undefined);
    setTime(undefined);
    setRepeat(undefined);
    setPriority(undefined);
    setProject(undefined);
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
  const tagged = parseProject(text);
  const flagged = parsePriority(tagged.text);
  const when = parseWhen(flagged.text, now);
  const trimmed = (when.text || tagged.text).trim();

  const values = {
    day: day !== undefined ? day : when.day,
    time: time !== undefined ? time : when.time,
    repeat: repeat !== undefined ? repeat : when.repeat,
    priority: priority ?? flagged.priority ?? 0,
    project: project !== undefined ? project : (projects.find((p) => p.toLowerCase() === tagged.project?.toLowerCase()) ?? tagged.project),
  };
  const dated = values.day !== null;

  function submit(again: boolean) {
    if (!trimmed || pending) return;
    const id = crypto.randomUUID();
    const label = trimmed;
    startTransition(async () => {
      await addTask(id, label, values.day, dated ? values.time : null, dated ? values.repeat : null, values.priority, values.project);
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
          aria-label="New task"
          className="-my-1 -mr-2 gap-1.5 rounded-full text-muted-foreground hover:text-foreground"
        >
          <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} className="size-4" />
          Add
          <Kbd className="h-5 min-w-5 rounded-full max-sm:hidden">{SHORTCUT.toUpperCase()}</Kbd>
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
        New task
        <Kbd className="ml-0.5 h-6 min-w-6 rounded-full bg-primary-foreground/12 text-primary-foreground/70 max-sm:hidden">
          {SHORTCUT.toUpperCase()}
        </Kbd>
      </Button>
      )}
      <DialogContent
        showCloseButton={false}
        className="gap-0 overflow-hidden rounded-2xl p-0 sm:top-[22%] sm:max-w-2xl sm:translate-y-0"
      >
        <DialogTitle className="sr-only">New task</DialogTitle>
        <DialogDescription className="sr-only">
          Type the task. Dates, times, !priority and #project in the text are picked up.
        </DialogDescription>
        <form id="quick-add" onSubmit={onSubmit} className="flex flex-col gap-5 px-6 pt-6 pb-5">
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
            placeholder="Call the bank fri 10:00 #home"
            maxLength={300}
            aria-label="Task"
            className="w-full bg-transparent text-[1.375rem] leading-tight tracking-tight outline-none placeholder:text-faint"
          />
          <div className="flex flex-wrap items-center gap-2">
            <DateField
              value={values.day}
              onChange={(next) => {
                setDay(next);
                if (next === null) {
                  setTime(null);
                  setRepeat(null);
                }
              }}
              today={today}
              optional
            />
            <TimeField
              value={dated ? values.time : null}
              onChange={(next) => {
                setTime(next);
                if (next && !dated) setDay(today);
              }}
            />
            <RepeatField
              value={dated ? values.repeat : null}
              onChange={(next) => {
                setRepeat(next);
                if (next && !dated) setDay(today);
              }}
              day={values.day ?? today}
            />
            <PriorityChip value={values.priority} onChange={setPriority} />
            <ProjectField value={values.project} onChange={setProject} projects={projects} />
          </div>
        </form>

        <div className="flex items-center justify-between gap-4 bg-muted/50 px-6 py-3">
          <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
            {added ? (
              <>
                <HugeiconsIcon icon={CheckmarkCircle02Icon} size={16} strokeWidth={1.75} className="shrink-0 text-signal" />
                <span className="truncate text-foreground">Added “{added}”</span>
              </>
            ) : (
              <span className="hidden items-center gap-1.5 sm:inline-flex">
                <Kbd>⇧</Kbd>
                <Kbd>
                  <HugeiconsIcon icon={ArrowTurnBackwardIcon} size={12} strokeWidth={2} />
                </Kbd>
                <span className="ml-1">add another</span>
              </span>
            )}
          </p>
          <Button type="submit" form="quick-add" className="h-9 shrink-0 gap-2 rounded-full pr-2 pl-4" disabled={!trimmed || pending}>
            {pending && <Spinner size={15} />}
            Add task
            <Kbd className="h-5 bg-primary-foreground/15 text-primary-foreground/80">
              <HugeiconsIcon icon={ArrowTurnBackwardIcon} size={12} strokeWidth={2} />
            </Kbd>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

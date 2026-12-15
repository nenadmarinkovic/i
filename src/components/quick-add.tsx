"use client";

import { ArrowTurnBackwardIcon, CheckmarkCircle02Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRef, useState, useTransition, type FormEvent } from "react";

import { addTask } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DateField, PriorityChip, ProjectField, RepeatField, TimeField } from "@/components/item-fields";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { localDay } from "@/lib/dates";
import { parsePriority, type Priority } from "@/lib/priority";
import { parseProject } from "@/lib/project";
import { runAction } from "@/lib/run-action";
import { useShortcut } from "@/lib/use-shortcut";
import { parseWhen, type Repeat } from "@/lib/when";

const SHORTCUT = "n";

export function QuickAdd({ compact = false, projects = [] }: { compact?: boolean; projects?: string[] }) {
  const [open, setOpen] = useState(false);

  useShortcut(SHORTCUT, () => setOpen(true));

  return (
    <>
      {compact ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setOpen(true)}
          aria-label="New task"
          className="h-8 gap-1.5 rounded-full bg-tint pr-3.5 pl-3 text-[0.8125rem] text-foreground transition-[background-color,scale] duration-200 hover:bg-tint-strong active:scale-[0.96]"
        >
          <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2.25} className="size-3.5 text-live-ink" />
          Add
        </Button>
      ) : (
        <Button
          size="lg"
          onClick={() => setOpen(true)}
          className="h-11 gap-2 rounded-full pr-5 pl-4 text-[0.9375rem] transition-[background-color,scale] duration-200 hover:bg-primary/85 active:scale-[0.97]"
        >
          <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} className="size-4.5" />
          New task
        </Button>
      )}
      <TaskDialog open={open} onOpenChange={setOpen} projects={projects} />
    </>
  );
}

export function TaskDialog({
  open,
  onOpenChange,
  projects = [],
  presetDay = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projects?: string[];
  presetDay?: string | null;
}) {
  const [text, setText] = useState("");
  const [day, setDay] = useState<string | null | undefined>(undefined);
  const [time, setTime] = useState<string | null | undefined>(undefined);
  const [repeat, setRepeat] = useState<Repeat | null | undefined>(undefined);
  const [priority, setPriority] = useState<Priority | undefined>(undefined);
  const [project, setProject] = useState<string | null | undefined>(undefined);
  const [added, setAdded] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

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
    onOpenChange(value);
  }

  const now = new Date();
  const today = localDay(now);
  const tagged = parseProject(text);
  const typing = /(?:^|\s)#([\p{L}\p{N}_-]+)$/u.exec(text)?.[1] ?? "";
  const tagOf = (name: string) => name.trim().replace(/\s+/g, "-");
  const known = typing
    ? projects.filter((p) => tagOf(p).toLowerCase().startsWith(typing.toLowerCase()))
    : [];
  const guess = known.find((p) => tagOf(p).toLowerCase() === typing.toLowerCase()) ?? known[0];
  const ghost = guess ? tagOf(guess).slice(typing.length) : "";
  const complete = () => {
    if (!guess) return false;
    setText(`${text.slice(0, text.length - typing.length)}${tagOf(guess)} `);
    return true;
  };
  const named = (name: string | null) =>
    name === null
      ? null
      : (projects.find((p) => p.toLowerCase() === name.toLowerCase()) ??
        (known.length > 0 && name.toLowerCase() === typing.replace(/[_-]+/g, " ").toLowerCase() ? guess : undefined) ??
        name);
  const flagged = parsePriority(tagged.text);
  const when = parseWhen(flagged.text, now, presetDay);
  const trimmed = (when.text || tagged.text).trim();

  const values = {
    day: day !== undefined ? day : (when.day ?? presetDay),
    time: time !== undefined ? time : when.time,
    repeat: repeat !== undefined ? repeat : when.repeat,
    priority: priority ?? flagged.priority ?? 0,
    project: project !== undefined ? project : named(tagged.project),
  };
  const dated = values.day !== null;

  function submit(again: boolean) {
    if (!trimmed || pending) return;
    const id = crypto.randomUUID();
    const label = trimmed;
    startTransition(async () => {
      const result = await runAction(() => addTask(id, label, values.day, dated ? values.time : null, dated ? values.repeat : null, values.priority, values.project));
      if (!result.ok) return;
      reset();
      if (again) {
        setAdded(label);
        inputRef.current?.focus();
      } else {
        onOpenChange(false);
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
      <DialogContent
        showCloseButton={false}
        className="gap-0 overflow-hidden p-0 sm:top-[22%] sm:max-w-2xl sm:translate-y-0"
      >
        <DialogTitle className="sr-only">New task</DialogTitle>
        <DialogDescription className="sr-only">
          Type the task. Dates, times, !priority and #project in the text are picked up.
        </DialogDescription>
        <form id="quick-add" onSubmit={onSubmit} className="flex flex-col gap-5 px-6 pt-6 pb-5">
          <div className="relative">
          {ghost && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 overflow-hidden text-[1.375rem] leading-tight tracking-tight whitespace-pre"
            >
              <span className="invisible">{text}</span>
              <span className="text-faint">{ghost}</span>
              <Kbd className="ml-2 -translate-y-0.5 align-middle">Tab</Kbd>
            </div>
          )}
          <input
            ref={inputRef}
            autoFocus
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setAdded(null);
            }}
            onKeyDown={(event) => {
              const atEnd = event.currentTarget.selectionStart === text.length;
              if (ghost && atEnd && (event.key === "Tab" || event.key === "ArrowRight") && !event.shiftKey) {
                event.preventDefault();
                complete();
                return;
              }
              if (event.key === "Enter" && (event.shiftKey || event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                submit(true);
              }
            }}
            placeholder="Call the bank fri 10:00 #home"
            maxLength={300}
            aria-label="Task"
            className="relative w-full bg-transparent text-[1.375rem] leading-tight tracking-tight outline-none placeholder:text-faint"
          />
          </div>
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

        <div className="flex items-center justify-between gap-4 border-t px-6 py-3">
          <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
            {added ? (
              <>
                <HugeiconsIcon icon={CheckmarkCircle02Icon} size={16} strokeWidth={1.75} className="shrink-0 text-positive-ink" />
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

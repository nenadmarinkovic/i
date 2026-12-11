"use client";

import {
  Calendar03Icon,
  Cancel01Icon,
  Clock01Icon,
  Delete02Icon,
  Flag02Icon,
  Folder01Icon,
  PlusSignIcon,
  MoreHorizontalIcon,
  RepeatIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { ConfirmDelete } from "@/components/confirm-delete";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { addDays, localDay } from "@/lib/dates";
import { PRIORITIES, priorityTone, type Priority } from "@/lib/priority";
import { cn } from "@/lib/utils";
import { REPEATS, dayLabel, repeatLabel, type Repeat } from "@/lib/when";

const asDate = (day: string) => new Date(`${day}T12:00:00`);
const pad = (n: number) => String(n).padStart(2, "0");

function Chip({
  icon,
  label,
  active,
  tone,
  clearable,
  className,
  ...props
}: {
  icon: IconSvgElement;
  label: ReactNode;
  active: boolean;
  tone?: string;
  clearable?: boolean;
} & React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-sm whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/35",
        active
          ? "bg-foreground/7 font-medium text-foreground hover:bg-foreground/10 dark:bg-foreground/10 dark:hover:bg-foreground/15"
          : "bg-muted text-muted-foreground hover:bg-muted/70 hover:text-foreground",
        active && clearable && "pr-8",
        className,
      )}
    >
      <HugeiconsIcon
        icon={icon}
        size={16}
        strokeWidth={1.75}
        className={cn(
          "shrink-0",
          tone ?? (active ? "text-foreground" : "text-faint"),
        )}
      />
      <span className="min-w-0 truncate">{label}</span>
    </button>
  );
}

function Field({
  children,
  onClear,
}: {
  children: ReactNode;
  onClear?: () => void;
}) {
  return (
    <span className="relative inline-flex">
      {children}
      {onClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear"
          className="absolute top-1/2 right-2 flex size-5 -translate-y-1/2 items-center justify-center rounded-full text-faint outline-none hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={11} strokeWidth={2.25} />
        </button>
      )}
    </span>
  );
}

function Option({
  selected,
  children,
  hint,
  ...props
}: { selected?: boolean; hint?: ReactNode } & React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted",
        selected && "font-medium",
      )}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint && <span className="text-xs text-faint">{hint}</span>}
      <HugeiconsIcon
        icon={Tick02Icon}
        size={14}
        strokeWidth={2}
        className={cn("text-foreground", !selected && "invisible")}
      />
    </button>
  );
}

export function DateField({
  value,
  onChange,
  today,
  optional,
}: {
  value: string | null;
  onChange: (day: string | null) => void;
  today: string;
  optional?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const now = asDate(today);
  const saturday = addDays(now, (6 - now.getDay() + 7) % 7 || 7);
  const monday = addDays(now, (8 - now.getDay()) % 7 || 7);
  const quick = [
    { label: "Today", day: today },
    { label: "Tomorrow", day: localDay(addDays(now, 1)) },
    { label: "This weekend", day: localDay(saturday) },
    { label: "Next week", day: localDay(monday) },
  ];
  const pick = (day: string | null) => {
    onChange(day);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Field
        onClear={optional && value !== null ? () => onChange(null) : undefined}
      >
        <PopoverTrigger
          render={
            <Chip
              icon={Calendar03Icon}
              label={value ? dayLabel(value, today) : "Date"}
              active={value !== null}
              clearable={optional}
              tone={
                value !== null && value < today ? "text-signal-ink" : undefined
              }
            />
          }
        />
      </Field>
      <PopoverContent align="start" className="w-auto gap-1 p-1.5">
        <div className="flex flex-col">
          {quick.map((item) => (
            <Option
              key={item.label}
              selected={value === item.day}
              hint={asDate(item.day).toLocaleDateString("en-GB", {
                weekday: "short",
                day: "numeric",
                month: "short",
              })}
              onClick={() => pick(item.day)}
            >
              {item.label}
            </Option>
          ))}
          {optional && (
            <Option selected={value === null} onClick={() => pick(null)}>
              No date
            </Option>
          )}
        </div>
        <div className="mx-1 h-px bg-muted" />
        <Calendar
          mode="single"
          weekStartsOn={1}
          selected={value ? asDate(value) : undefined}
          defaultMonth={value ? asDate(value) : now}
          onSelect={(date) => date && pick(localDay(date))}
          disabled={{ before: now }}
          className="p-1"
        />
      </PopoverContent>
    </Popover>
  );
}

const SLOTS = [
  "08:00",
  "09:00",
  "10:00",
  "12:00",
  "14:00",
  "16:00",
  "18:00",
  "20:00",
];

export function TimeField({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (time: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const pick = (time: string | null) => {
    onChange(time);
    setOpen(false);
  };
  const inAnHour = () => {
    const at = new Date(Date.now() + 60 * 60_000);
    return `${pad(at.getHours())}:${pad(at.getMinutes())}`;
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Field onClear={value !== null ? () => onChange(null) : undefined}>
        <PopoverTrigger
          render={
            <Chip
              icon={Clock01Icon}
              label={value ?? "Time"}
              active={value !== null}
              clearable
            />
          }
        />
      </Field>
      <PopoverContent align="start" className="w-64 gap-3 p-3">
        <div className="grid grid-cols-4 gap-1.5">
          {SLOTS.map((slot) => (
            <button
              key={slot}
              type="button"
              onClick={() => pick(slot)}
              className={cn(
                "h-8 rounded-md text-sm tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/35",
                value === slot
                  ? "bg-foreground text-background"
                  : "bg-muted hover:bg-muted/70",
              )}
            >
              {slot}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <ExactTime key={value ?? ""} value={value} onCommit={onChange} />
          <button
            type="button"
            onClick={() => pick(inAnHour())}
            className="h-8 rounded-md bg-muted px-2.5 text-sm whitespace-nowrap hover:bg-muted/70"
          >
            In 1 h
          </button>
        </div>
        <Option selected={value === null} onClick={() => pick(null)}>
          No time, any time that day
        </Option>
      </PopoverContent>
    </Popover>
  );
}

function ExactTime({
  value,
  onCommit,
}: {
  value: string | null;
  onCommit: (time: string | null) => void;
}) {
  const [draft, setDraft] = useState(value ?? "");
  const latest = useRef({ draft, value, onCommit, sent: value });

  useEffect(() => {
    latest.current = { ...latest.current, draft, value, onCommit };
  });

  useEffect(
    () => () => {
      const { draft, sent, onCommit } = latest.current;
      const next = draft || null;
      if (next !== sent) onCommit(next);
    },
    [],
  );

  function commit() {
    const next = draft || null;
    if (next === latest.current.sent) return;
    latest.current.sent = next;
    onCommit(next);
  }

  return (
    <Input
      type="time"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        commit();
      }}
      aria-label="Exact time"
      className="h-8 flex-1 tabular-nums"
    />
  );
}

export function RepeatField({
  value,
  onChange,
  day,
}: {
  value: Repeat | null;
  onChange: (repeat: Repeat | null) => void;
  day: string;
}) {
  const [open, setOpen] = useState(false);
  const pick = (repeat: Repeat | null) => {
    onChange(repeat);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Field onClear={value !== null ? () => onChange(null) : undefined}>
        <PopoverTrigger
          render={
            <Chip
              icon={RepeatIcon}
              label={value ? repeatLabel(value, day) : "Repeat"}
              active={value !== null}
              clearable
            />
          }
        />
      </Field>
      <PopoverContent align="start" className="w-56 gap-0 p-1.5">
        <Option selected={value === null} onClick={() => pick(null)}>
          Does not repeat
        </Option>
        {REPEATS.map((repeat) => (
          <Option
            key={repeat}
            selected={value === repeat}
            onClick={() => pick(repeat)}
          >
            {repeatLabel(repeat, day)}
          </Option>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export function ProjectField({
  value,
  onChange,
  projects,
}: {
  value: string | null;
  onChange: (project: string | null) => void;
  projects: string[];
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const name = query.replace(/\s+/g, " ").trim().slice(0, 40);
  const known = [...new Set(value ? [value, ...projects] : projects)];
  const matches = known.filter((p) =>
    p.toLowerCase().includes(name.toLowerCase()),
  );
  const exact = known.some((p) => p.toLowerCase() === name.toLowerCase());
  const pick = (project: string | null) => {
    onChange(project);
    setOpen(false);
    setQuery("");
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <Field onClear={value !== null ? () => onChange(null) : undefined}>
        <PopoverTrigger
          render={
            <Chip
              icon={Folder01Icon}
              label={value ?? "Project"}
              active={value !== null}
              clearable
              className="max-w-56"
            />
          }
        />
      </Field>
      <PopoverContent align="start" className="w-64 gap-1 p-1.5">
        <Input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            if (!name) return;
            pick(
              known.find((p) => p.toLowerCase() === name.toLowerCase()) ??
                matches[0] ??
                name,
            );
          }}
          placeholder="Find or create a project"
          aria-label="Project"
          className="h-9 rounded-lg"
        />
        <div className="flex max-h-64 flex-col overflow-y-auto scrollbar-stable pt-1">
          {matches.map((project) => (
            <Option
              key={project}
              selected={value === project}
              onClick={() => pick(project)}
            >
              {project}
            </Option>
          ))}
          {name && !exact && (
            <button
              type="button"
              onClick={() => pick(name)}
              className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted"
            >
              <HugeiconsIcon
                icon={PlusSignIcon}
                size={14}
                strokeWidth={2}
                className="shrink-0 text-faint"
              />
              <span className="min-w-0 truncate">Create “{name}”</span>
            </button>
          )}
          {!name && (
            <Option selected={value === null} onClick={() => pick(null)}>
              No project
            </Option>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function PriorityField({
  value,
  onChange,
}: {
  value: Priority;
  onChange: (priority: Priority) => void;
}) {
  return (
    <ToggleGroup
      value={value ? [String(value)] : []}
      onValueChange={(next) =>
        onChange((next.length ? Number(next[next.length - 1]) : 0) as Priority)
      }
      spacing={1}
      aria-label="Priority"
      className="rounded-full bg-muted p-0.5"
    >
      {PRIORITIES.map((p) => (
        <ToggleGroupItem
          key={p.value}
          value={String(p.value)}
          aria-label={`${p.label} priority`}
          className="h-8 gap-1.5 rounded-full px-3 text-sm font-normal text-muted-foreground hover:bg-background/60 aria-pressed:bg-background aria-pressed:font-medium aria-pressed:text-foreground dark:hover:bg-card/60 dark:aria-pressed:bg-card"
        >
          <HugeiconsIcon
            icon={Flag02Icon}
            size={14}
            strokeWidth={2}
            className={priorityTone(p.value)}
          />
          {p.short}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function PriorityChip({
  value,
  onChange,
}: {
  value: Priority;
  onChange: (priority: Priority) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = PRIORITIES.find((p) => p.value === value);
  const pick = (priority: Priority) => {
    onChange(priority);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Field onClear={value ? () => onChange(0) : undefined}>
        <PopoverTrigger
          render={
            <Chip
              icon={Flag02Icon}
              label={current?.label ?? "Priority"}
              active={value !== 0}
              tone={value ? priorityTone(value) : undefined}
              clearable
            />
          }
        />
      </Field>
      <PopoverContent align="start" className="w-48 gap-0 p-1.5">
        {PRIORITIES.map((p) => (
          <Option
            key={p.value}
            selected={value === p.value}
            onClick={() => pick(p.value)}
          >
            <span className="inline-flex items-center gap-2">
              <HugeiconsIcon
                icon={Flag02Icon}
                size={14}
                strokeWidth={2}
                className={priorityTone(p.value)}
              />
              {p.label}
            </span>
          </Option>
        ))}
        <Option selected={value === 0} onClick={() => pick(0)}>
          No priority
        </Option>
      </PopoverContent>
    </Popover>
  );
}

export function PriorityFlag({
  value,
  className,
}: {
  value: Priority;
  className?: string;
}) {
  if (!value) return null;
  return (
    <HugeiconsIcon
      icon={Flag02Icon}
      size={14}
      strokeWidth={2}
      aria-label={`${PRIORITIES.find((p) => p.value === value)?.label} priority`}
      className={cn("shrink-0", priorityTone(value), className)}
    />
  );
}

export function EditorRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-6">
      <span className="text-sm text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

export function ItemEditor({
  label,
  title,
  onDelete,
  children,
}: {
  label: string;
  title: string;
  onDelete: () => void;
  children: ReactNode;
}) {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={label}
            className="flex size-8 items-center justify-center rounded-full text-faint outline-none transition-colors hover:bg-foreground/6 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35"
          >
            <HugeiconsIcon
              icon={MoreHorizontalIcon}
              size={18}
              strokeWidth={2}
            />
          </button>
        }
      />
      <PopoverContent
        align="end"
        sideOffset={6}
        initialFocus={(type) => type === "keyboard"}
        className="w-[min(26rem,calc(100vw-2rem))] gap-0 overflow-hidden rounded-2xl p-0"
      >
        <div className="flex flex-col gap-1.5 px-6 pt-6 pb-4">
          <p className="text-xs font-medium text-faint">Edit</p>
          <p className="line-clamp-2 text-base font-medium text-pretty">
            {title}
          </p>
        </div>
        <div className="flex flex-col gap-0.5 px-6 pb-5">{children}</div>
        <div className="flex items-center justify-between gap-4 px-5 pt-1 pb-5">
          <ConfirmDelete
            title={`Delete “${title}”?`}
            description="This task will be gone for good."
            onConfirm={onDelete}
            trigger={
              <button
                type="button"
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-destructive/10 pr-3.5 pl-3 text-[0.8125rem] font-medium text-destructive outline-none transition-[background-color,scale] duration-200 hover:bg-destructive/15 focus-visible:ring-3 focus-visible:ring-destructive/25 active:scale-[0.96] dark:bg-destructive/15 dark:hover:bg-destructive/25"
              >
                <HugeiconsIcon
                  icon={Delete02Icon}
                  size={15}
                  strokeWidth={1.75}
                />
                Delete task
              </button>
            }
          />
          <span className="text-xs text-faint">Changes save automatically</span>
        </div>
      </PopoverContent>
    </Popover>
  );
}

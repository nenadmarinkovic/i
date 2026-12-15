"use client";

import {
  ArrowLeft01Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { getISOWeek } from "date-fns";
import Link from "next/link";
import { memo, useRef, useState, useSyncExternalStore } from "react";

import { setTaskDone } from "@/app/actions";
import { Clock } from "@/components/clock";
import { TaskDialog } from "@/components/quick-add";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
} from "@/components/ui/popover";
import { localDay } from "@/lib/dates";
import { runAction } from "@/lib/run-action";
import { cn } from "@/lib/utils";

export type DayTask = {
  id: string;
  text: string;
  day: string;
  time: string | null;
  done: boolean;
};

function asDate(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, 1000);
  return () => clearInterval(timer);
}

function minuteNow() {
  return new Date().toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

const NAV =
  "flex size-7 items-center justify-center justify-self-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-tint hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/35";

const DOT =
  "[&_button]:after:pointer-events-none [&_button]:after:absolute [&_button]:after:bottom-[3px] [&_button]:after:left-1/2 [&_button]:after:size-1 [&_button]:after:-translate-x-1/2 [&_button]:after:rounded-full";

const Month = memo(function Month({
  today,
  due,
  finished,
  active,
  month,
  setMonth,
  onPick,
}: {
  today: string;
  due: string[];
  finished: string[];
  active: string | null;
  month: Date;
  setMonth: (month: Date) => void;
  onPick: (day: string) => void;
}) {
  const now = asDate(today);
  return (
    <Calendar
      mode="single"
      weekStartsOn={1}
      required
      selected={now}
      onSelect={() => {}}
      month={month}
      onMonthChange={setMonth}
      hideNavigation
      onDayClick={(date) => onPick(localDay(date))}
      modifiers={{
        upcoming: due.filter((day) => day >= today).map(asDate),
        overdue: due.filter((day) => day < today).map(asDate),
        finished: finished.map(asDate),
        active: active ? [asDate(active)] : [],
        past: { before: now },
      }}
      formatters={{
        formatWeekdayName: (date) =>
          date.toLocaleDateString("en-GB", { weekday: "narrow" }),
      }}
      modifiersClassNames={{
        past: "[&_button]:text-faint",
        active:
          "[&_button]:bg-tint-strong [&_button[data-selected-single=true]]:bg-primary/85",
        upcoming: `${DOT} [&_button]:after:bg-live [&_button[data-selected-single=true]]:after:bg-primary-foreground`,
        overdue: `${DOT} [&_button]:after:bg-alert`,
        finished: `${DOT} [&_button]:after:bg-faint/50 [&_button[data-selected-single=true]]:after:bg-primary-foreground/60`,
      }}
      classNames={{
        month_caption: "hidden",
        today: "text-foreground",
        week: "mt-0.5 flex w-full",
        weekday:
          "flex-1 pb-1 text-[0.6875rem] font-medium text-faint select-none",
      }}
      className="w-full bg-transparent p-0 [--cell-radius:1.3rem] [--cell-size:--spacing(8)] [&_button]:rounded-full! [&_button]:text-[0.8125rem] [&_button]:font-medium [&_button]:tabular-nums [&_button:hover]:bg-tint-strong [&_button[data-selected-single=true]:hover]:bg-primary/85 [&_button[data-selected-single=true]:hover]:text-primary-foreground [&_td_button]:ring-0! [&_td_button:focus-visible]:ring-2! [&_td_button:focus-visible]:ring-ring/40! [&_td]:aspect-auto [&_td_button]:mx-auto [&_td_button]:aspect-auto [&_td_button]:size-8 [&_td_button]:min-w-8"
    />
  );
});

function longDay(day: string) {
  return asDate(day).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

const FOLD_AFTER = 3;

function byTime(a: DayTask, b: DayTask) {
  return (a.time ?? "99:99").localeCompare(b.time ?? "99:99");
}

function DayTasks({
  day,
  today,
  tasks,
  onAdd,
}: {
  day: string;
  today: string;
  tasks: DayTask[];
  onAdd: () => void;
}) {
  const own = tasks.filter((task) => task.day === day);
  const [settled] = useState(
    () => new Map(own.map((task) => [task.id, task.done])),
  );
  const [marked, setMarked] = useState<Map<string, boolean>>(new Map());
  const [unfolded, setUnfolded] = useState(false);
  const past = day < today;
  const isDone = (task: DayTask) => marked.get(task.id) ?? task.done;
  const wasDone = (task: DayTask) => settled.get(task.id) ?? task.done;
  const open = own.filter((task) => !wasDone(task)).sort(byTime);
  const closed = own.filter(wasDone).sort(byTime);
  const folded = closed.length > FOLD_AFTER && !unfolded;
  const doneCount = own.filter(isDone).length;

  function mark(id: string, done: boolean) {
    setMarked((before) => new Map(before).set(id, done));
  }

  function toggle(task: DayTask) {
    const done = !isDone(task);
    mark(task.id, done);
    void runAction(() => setTaskDone(task.id, done)).then((result) => {
      if (!result.ok) mark(task.id, !done);
    });
  }

  function row(task: DayTask) {
    const done = isDone(task);
    return (
      <li
        key={task.id}
        className="flex min-h-9 items-center gap-2.5 rounded-lg px-1.5"
      >
        <Checkbox
          checked={done}
          onCheckedChange={() => toggle(task)}
          aria-label={
            done
              ? `Mark "${task.text}" as not done`
              : `Mark "${task.text}" as done`
          }
          className={cn(
            "size-4 shrink-0 cursor-pointer rounded-full border-[1.5px] data-checked:border-positive data-checked:bg-positive data-checked:text-on-tone dark:data-checked:bg-positive [&_[data-slot=checkbox-indicator]>svg]:size-2.5",
            !done &&
              (past
                ? "border-alert/70 hover:border-alert hover:bg-alert/10"
                : "border-foreground/30 hover:border-foreground/60 hover:bg-tint"),
          )}
        />
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            done && "text-faint line-through",
          )}
        >
          {task.text}
        </span>
        {task.time && (
          <span className="shrink-0 text-[0.8125rem] text-faint tabular-nums">
            {task.time}
          </span>
        )}
      </li>
    );
  }

  return (
    <>
      <div className="flex items-start justify-between gap-3 px-1.5 pt-1">
        <div className="flex min-w-0 flex-col gap-0.5">
          <PopoverTitle className="truncate">
            {day === today ? "Today" : longDay(day)}
          </PopoverTitle>
          {doneCount > 0 && (
            <span className="text-[0.8125rem] text-faint tabular-nums">
              {doneCount === own.length
                ? "All done"
                : `${doneCount} of ${own.length} done`}
            </span>
          )}
        </div>
        <Link
          href="/tasks?by=date"
          className="inline-flex shrink-0 items-center gap-0.5 text-[0.8125rem] text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground"
        >
          Tasks
          <HugeiconsIcon icon={ArrowUpRight01Icon} size={13} strokeWidth={2} />
        </Link>
      </div>
      {own.length > 0 ? (
        <ul className="flex max-h-72 flex-col overflow-y-auto">
          {open.map(row)}
          {folded ? (
            <li>
              <button
                type="button"
                onClick={() => setUnfolded(true)}
                className="flex h-9 w-full items-center gap-2.5 rounded-lg px-1.5 text-left text-faint outline-none transition-colors hover:bg-tint hover:text-foreground focus-visible:bg-tint focus-visible:text-foreground"
              >
                <span className="flex size-4 shrink-0 items-center justify-center">
                  <HugeiconsIcon icon={ArrowDown01Icon} size={14} strokeWidth={2} />
                </span>
                {closed.length} done
              </button>
            </li>
          ) : (
            closed.map(row)
          )}
        </ul>
      ) : (
        <p className="px-1.5 text-muted-foreground">Nothing planned.</p>
      )}
      {!past && (
        <button
          type="button"
          onClick={onAdd}
          className="flex h-9 items-center gap-2 rounded-lg px-1.5 text-left text-muted-foreground outline-none transition-colors hover:bg-tint hover:text-foreground focus-visible:bg-tint focus-visible:text-foreground"
        >
          <HugeiconsIcon
            icon={PlusSignIcon}
            size={14}
            strokeWidth={2.25}
            className="ml-0.5 text-live-ink"
          />
          Add task
        </button>
      )}
    </>
  );
}

export function TimeCard({
  today,
  tasks,
  projects,
}: {
  today: string;
  tasks: DayTask[];
  projects: string[];
}) {
  const now = asDate(today);
  const due = [
    ...new Set(tasks.filter((task) => !task.done).map((task) => task.day)),
  ];
  const finished = [...new Set(tasks.map((task) => task.day))].filter(
    (day) => !due.includes(day),
  );
  const [picked, setPicked] = useState<string | null>(null);
  const [opened, setOpened] = useState(0);
  const [view, setView] = useState<"none" | "day" | "add">("none");
  const card = useRef<HTMLDivElement>(null);
  const pick = (day: string) => {
    setPicked(day);
    setOpened((count) => count + 1);
    setView("day");
  };
  const anchor = {
    getBoundingClientRect: () => {
      const cell = card.current?.querySelector(`td[data-day="${picked}"]`);
      return (cell ?? card.current ?? document.body).getBoundingClientRect();
    },
  };
  const time = useSyncExternalStore(subscribe, minuteNow, () => null);
  const [month, setMonth] = useState(
    new Date(now.getFullYear(), now.getMonth(), 1),
  );
  const current =
    month.getFullYear() === now.getFullYear() &&
    month.getMonth() === now.getMonth();
  const shift = (by: number) =>
    setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));

  return (
    <div ref={card} className="flex flex-col gap-6">
      <div className="flex items-center justify-center gap-5">
        <Clock className="size-36 shrink-0" />
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xl leading-tight font-semibold tracking-[-0.02em]">
            {now.toLocaleDateString("en-GB", { weekday: "long" })}
          </span>
          <span className="text-sm leading-snug text-muted-foreground">
            {now.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}
          </span>
          <span className="mt-1 flex items-center gap-2 text-sm leading-tight tabular-nums">
            <span className="font-medium">{time ?? "\u00a0"}</span>
            <span className="size-1 rounded-full bg-faint/60" />
            <span className="text-faint">Week {getISOWeek(now)}</span>
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-7 items-center">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => shift(-1)}
            className={NAV}
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} size={15} strokeWidth={2} />
          </button>
          <button
            type="button"
            disabled={current}
            title={current ? undefined : "Back to today"}
            onClick={() =>
              setMonth(new Date(now.getFullYear(), now.getMonth(), 1))
            }
            className="col-span-5 justify-self-center rounded-full px-1 text-sm font-medium outline-none enabled:hover:opacity-70 focus-visible:ring-3 focus-visible:ring-ring/35"
          >
            {month.toLocaleDateString("en-GB", { month: "long" })}{" "}
            <span className="font-normal text-faint">
              {month.getFullYear()}
            </span>
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => shift(1)}
            className={NAV}
          >
            <HugeiconsIcon icon={ArrowRight01Icon} size={15} strokeWidth={2} />
          </button>
        </div>
        <Month
          today={today}
          due={due}
          finished={finished}
          active={view === "day" ? picked : null}
          month={month}
          setMonth={setMonth}
          onPick={pick}
        />
      </div>
      <Popover
        open={view === "day"}
        onOpenChange={(open) => !open && setView("none")}
      >
        <PopoverContent
          anchor={anchor}
          className="w-72 gap-1.5 p-2">
          {picked && (
            <DayTasks
              key={`${picked}:${opened}`}
              day={picked}
              today={today}
              tasks={tasks}
              onAdd={() => setView("add")}
            />
          )}
        </PopoverContent>
      </Popover>
      <TaskDialog
        open={view === "add"}
        onOpenChange={(open) => setView(open ? "add" : "none")}
        projects={projects}
        presetDay={picked}
      />
    </div>
  );
}

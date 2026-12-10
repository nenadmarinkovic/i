"use client";

import { Clock01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { startTransition, useOptimistic, useState } from "react";

import { addReminder, deleteReminder, renameReminder, setReminderDone } from "@/app/actions";
import { Composer } from "@/components/composer";
import { DoneToggle, Empty, ItemRow } from "@/components/item-row";
import { localDay } from "@/lib/dates";
import { isOverdue, parseWhen, whenLabel } from "@/lib/when";
import { cn } from "@/lib/utils";

type Reminder = { id: string; text: string; day: string; time: string | null; done: boolean };

type Change =
  | { type: "add"; reminder: Reminder }
  | { type: "toggle"; id: string; done: boolean }
  | { type: "rename"; id: string; text: string }
  | { type: "delete"; id: string };

function apply(items: Reminder[], change: Change): Reminder[] {
  switch (change.type) {
    case "add":
      return [...items, change.reminder].sort(
        (a, b) => a.day.localeCompare(b.day) || (a.time ?? "").localeCompare(b.time ?? ""),
      );
    case "toggle":
      return items.map((r) => (r.id === change.id ? { ...r, done: change.done } : r));
    case "rename":
      return items.map((r) => (r.id === change.id ? { ...r, text: change.text } : r));
    case "delete":
      return items.filter((r) => r.id !== change.id);
  }
}

export function ReminderList({ items, today, tomorrow, now }: { items: Reminder[]; today: string; tomorrow: string; now: string }) {
  const [reminders, change] = useOptimistic(items, apply);
  const [text, setText] = useState("");
  const [showDone, setShowDone] = useState(false);

  function run(next: Change, action: () => Promise<void>) {
    startTransition(async () => {
      change(next);
      await action();
    });
  }

  const preview = text.trim() ? parseWhen(text, new Date()) : null;

  const open = reminders.filter((r) => !r.done);
  const groups = [
    { key: "overdue", label: "Overdue", items: open.filter((r) => isOverdue(r, today, now)) },
    { key: "today", label: "Today", items: open.filter((r) => r.day === today && !isOverdue(r, today, now)) },
    { key: "tomorrow", label: "Tomorrow", items: open.filter((r) => r.day === tomorrow) },
    { key: "later", label: "Later", items: open.filter((r) => r.day > tomorrow) },
  ].filter((group) => group.items.length > 0);
  const done = reminders.filter((r) => r.done);

  const row = (reminder: Reminder, group?: string) => {
    const overdue = isOverdue(reminder, today, now);
    const aside =
      group === "today" || group === "tomorrow"
        ? (reminder.time ?? undefined)
        : whenLabel(reminder.day, reminder.time, today);
    return (
      <ItemRow
        key={reminder.id}
        text={reminder.text}
        done={reminder.done}
        urgent={overdue}
        aside={aside}
        onToggle={() =>
          run({ type: "toggle", id: reminder.id, done: !reminder.done }, () => setReminderDone(reminder.id, !reminder.done))
        }
        onDelete={() => run({ type: "delete", id: reminder.id }, () => deleteReminder(reminder.id))}
        onRename={(value) => run({ type: "rename", id: reminder.id, text: value }, () => renameReminder(reminder.id, value))}
      />
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <Composer
        id="reminder"
        label="Add reminder"
        placeholder="Remind me to… tomorrow 15:00"
        shortcut="r"
        value={text}
        onChange={setText}
        onSubmit={(value) => {
          const at = new Date();
          const parsed = parseWhen(value, at);
          const body = parsed.text || value;
          const day = parsed.day ?? localDay(at);
          const id = crypto.randomUUID();
          setText("");
          run({ type: "add", reminder: { id, text: body, day, time: parsed.time, done: false } }, () =>
            addReminder(id, body, day, parsed.time),
          );
        }}
      >
        {preview && (
          <p className="flex items-center gap-2 px-1 text-sm text-muted-foreground animate-in fade-in slide-in-from-top-1 duration-150">
            <HugeiconsIcon icon={Clock01Icon} size={14} strokeWidth={1.75} className="text-faint" />
            {preview.day || preview.time ? (
              <span className="font-medium text-foreground">{whenLabel(preview.day!, preview.time, localDay(new Date()))}</span>
            ) : (
              <span>
                <span className="font-medium text-foreground">Today</span>
                <span className="text-faint"> · add a time like “at 15:00”, “fri” or “in 2h”</span>
              </span>
            )}
          </p>
        )}
      </Composer>

      {groups.length > 0 ? (
        <div className="flex flex-col gap-5">
          {groups.map((group) => (
            <div key={group.key} className="flex flex-col gap-1">
              <p className={cn("eyebrow", group.key === "overdue" && "text-signal")}>{group.label}</p>
              <ul className="-mx-2 flex flex-col">{group.items.map((r) => row(r, group.key))}</ul>
            </div>
          ))}
        </div>
      ) : (
        <Empty>{done.length > 0 ? "Nothing left to remember today." : "No reminders. Press R and type something like “Call the bank fri 10:00”."}</Empty>
      )}

      {done.length > 0 && (
        <div className="flex flex-col gap-1">
          <DoneToggle count={done.length} open={showDone} onToggle={() => setShowDone((v) => !v)} />
          {showDone && <ul className="-mx-2 flex flex-col">{done.map((r) => row(r))}</ul>}
        </div>
      )}
    </div>
  );
}

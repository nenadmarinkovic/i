"use client";

import { startTransition, useOptimistic } from "react";

import { deleteReminder, renameReminder, setReminderDone, updateReminder } from "@/app/actions";
import { DateField, ItemEditor, PriorityField, RepeatField, TimeField } from "@/components/item-fields";
import { DoneGroup, Empty, Group, ItemRow, Keys, ListPage, Numbers, Panel } from "@/components/item-row";
import { QuickAdd } from "@/components/quick-add";
import { cn } from "@/lib/utils";
import type { Priority } from "@/lib/priority";
import { isOverdue, repeatLabel, whenLabel, type Repeat } from "@/lib/when";

type Reminder = { id: string; text: string; day: string; time: string | null; repeat: Repeat | null; priority: Priority; done: boolean };

type Change =
  | { type: "toggle"; id: string; done: boolean }
  | { type: "rename"; id: string; text: string }
  | { type: "update"; id: string; day: string; time: string | null; repeat: Repeat | null; priority: Priority }
  | { type: "delete"; id: string };

function apply(items: Reminder[], change: Change): Reminder[] {
  switch (change.type) {
    case "toggle":
      return items.map((r) => (r.id === change.id ? { ...r, done: change.done } : r));
    case "rename":
      return items.map((r) => (r.id === change.id ? { ...r, text: change.text } : r));
    case "update":
      return items
        .map((r) =>
          r.id === change.id ? { ...r, day: change.day, time: change.time, repeat: change.repeat, priority: change.priority } : r,
        )
        .sort((a, b) => a.day.localeCompare(b.day) || (a.time ?? "").localeCompare(b.time ?? ""));
    case "delete":
      return items.filter((r) => r.id !== change.id);
  }
}

function MacStatus({ mac }: { mac: { seen: string; age: number } | null }) {
  const seen = mac?.seen ?? null;
  const age = mac?.age ?? null;
  const connected = age !== null && age < 120;
  return (
    <p className="flex items-center gap-2 text-sm">
      <span className={cn("size-2 shrink-0 rounded-full", connected ? "bg-emerald-500" : "bg-faint/50")} />
      {connected ? (
        <span>
          Mac connected<span className="text-faint"> · checked {age! < 30 ? "just now" : `${Math.round(age!)} s ago`}</span>
        </span>
      ) : (
        <span className="text-muted-foreground">
          {seen ? `Mac last seen ${new Date(seen).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" })}` : "Mac not connected yet"}
        </span>
      )}
    </p>
  );
}

export function ReminderList({
  items,
  today,
  tomorrow,
  now,
  mac,
  morning,
}: {
  items: Reminder[];
  today: string;
  tomorrow: string;
  now: string;
  mac: { seen: string; age: number } | null;
  morning: string;
}) {
  const [reminders, change] = useOptimistic(items, apply);

  function run(next: Change, action: () => Promise<void>) {
    startTransition(async () => {
      change(next);
      await action();
    });
  }

  const open = reminders.filter((r) => !r.done);
  const groups = [
    { key: "overdue", label: "Overdue", items: open.filter((r) => isOverdue(r, today, now)) },
    { key: "today", label: "Today", items: open.filter((r) => r.day === today && !isOverdue(r, today, now)) },
    { key: "tomorrow", label: "Tomorrow", items: open.filter((r) => r.day === tomorrow) },
    { key: "later", label: "Later", items: open.filter((r) => r.day > tomorrow) },
  ].filter((group) => group.items.length > 0);
  const done = reminders.filter((r) => r.done);

  const save = (reminder: Reminder, patch: Partial<Pick<Reminder, "day" | "time" | "repeat" | "priority">>) => {
    const next = { day: reminder.day, time: reminder.time, repeat: reminder.repeat, priority: reminder.priority, ...patch };
    run({ type: "update", id: reminder.id, ...next }, () => updateReminder(reminder.id, next.day, next.time, next.repeat, next.priority));
  };

  const row = (reminder: Reminder, group?: string) => {
    const overdue = isOverdue(reminder, today, now);
    const when =
      group === "today" || group === "tomorrow"
        ? reminder.time
        : whenLabel(reminder.day, reminder.time, today);
    const aside = [reminder.repeat && repeatLabel(reminder.repeat, reminder.day), when].filter(Boolean).join(" · ") || undefined;
    return (
      <ItemRow
        key={reminder.id}
        text={reminder.text}
        done={reminder.done}
        priority={reminder.priority}
        editor={
          <ItemEditor label={`Details of "${reminder.text}"`}>
            <DateField value={reminder.day} onChange={(day) => save(reminder, { day: day ?? today })} today={today} />
            <TimeField value={reminder.time} onChange={(time) => save(reminder, { time })} />
            <RepeatField value={reminder.repeat} onChange={(repeat) => save(reminder, { repeat })} day={reminder.day} />
            <PriorityField value={reminder.priority} onChange={(priority) => save(reminder, { priority })} />
          </ItemEditor>
        }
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

  const count = (key: string) => groups.find((g) => g.key === key)?.items.length ?? 0;
  const overdue = count("overdue");
  const dueToday = count("today");

  return (
    <ListPage
      title="Reminders"
      summary={
        open.length === 0
          ? "Nothing to remember"
          : [
              overdue > 0 && `${overdue} overdue`,
              `${dueToday} today`,
              `${open.length - overdue - dueToday} coming up`,
            ]
              .filter(Boolean)
              .join(", ")
      }
      action={<QuickAdd kind="reminder" />}
      aside={
        <>
          <Numbers
            items={[
              { label: "Overdue", value: overdue, tone: "signal" },
              { label: "Today", value: dueToday },
              { label: "Later", value: open.length - overdue - dueToday },
            ]}
          />
          <Panel title="Notifications">
            <MacStatus mac={mac} />
            <ul className="flex flex-col gap-1.5 text-sm text-muted-foreground">
              <li>The Focus app on your Mac notifies you when a reminder is due.</li>
              <li>Reminders without a time notify at {morning}.</li>
              <li>Press Done on the notification to tick it off.</li>
            </ul>
          </Panel>
          <Panel title="Type it naturally">
            <Keys
              items={[
                ["at 15:00", "Today at a time"],
                ["fri 10:00", "A weekday"],
                ["in 2h", "In a while"],
                ["tomorrow", "Tomorrow"],
                ["24.12 9am", "A date"],
                ["every mon 9:00", "Repeating"],
              ]}
            />
          </Panel>
          <Panel title="Shortcuts">
            <Keys
              items={[
                ["R", "New reminder"],
                ["Click", "Rename"],
                ["⌘K", "Everything else"],
              ]}
            />
          </Panel>
        </>
      }
    >
      {groups.length > 0 ? (
        groups.map((group) => (
          <Group key={group.key} label={group.label} count={group.items.length} tone={group.key === "overdue" ? "signal" : undefined}>
            {group.items.map((r) => row(r, group.key))}
          </Group>
        ))
      ) : (
        <Empty>{done.length > 0 ? "Nothing left to remember today." : "No reminders. Press R and type something like “Call the bank fri 10:00”."}</Empty>
      )}
      {done.length > 0 && <DoneGroup count={done.length}>{done.map((r) => row(r))}</DoneGroup>}
    </ListPage>
  );
}

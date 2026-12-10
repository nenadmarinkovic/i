"use client";

import { startTransition, useOptimistic } from "react";

import { deleteReminder, renameReminder, setReminderDone } from "@/app/actions";
import { DoneGroup, Empty, Group, ItemRow, Keys, ListPage, Numbers, Panel } from "@/components/item-row";
import { QuickAdd } from "@/components/quick-add";
import { isOverdue, whenLabel } from "@/lib/when";

type Reminder = { id: string; text: string; day: string; time: string | null; done: boolean };

type Change =
  | { type: "toggle"; id: string; done: boolean }
  | { type: "rename"; id: string; text: string }
  | { type: "delete"; id: string };

function apply(items: Reminder[], change: Change): Reminder[] {
  switch (change.type) {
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
          <Panel title="Type it naturally">
            <Keys
              items={[
                ["at 15:00", "Today at a time"],
                ["fri 10:00", "A weekday"],
                ["in 2h", "In a while"],
                ["tomorrow", "Tomorrow"],
                ["24.12 9am", "A date"],
              ]}
            />
          </Panel>
          <Panel title="Shortcuts">
            <Keys
              items={[
                ["R", "New reminder"],
                ["Click", "Rename"],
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

"use client";

import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import type { ReactNode } from "react";

import { QuickAdd } from "@/components/quick-add";
import { useReminderRows, type Reminder } from "@/components/reminder-list";
import { HEADING, SUBTITLE } from "@/components/section";
import { useTodoRows, type Todo } from "@/components/todo-list";

function ListCard({
  href,
  title,
  subtitle,
  add,
  more,
  empty,
  children,
}: {
  href: string;
  title: string;
  subtitle: ReactNode;
  add: ReactNode;
  more: number;
  empty: string | null;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="flex h-full min-w-0 flex-col gap-2 rounded-2xl bg-card p-3 sm:p-4">
      <div className="flex min-h-10 items-center justify-between gap-4 px-4 pt-1 pb-1">
        <div className="flex min-w-0 items-baseline gap-3">
          <Link
            href={href}
            className={`${HEADING} group/title inline-flex items-center gap-1 outline-none hover:text-muted-foreground focus-visible:underline`}
          >
            {title}
            <HugeiconsIcon icon={ArrowRight01Icon} size={14} strokeWidth={2} className="text-faint" />
          </Link>
          <span className={`${SUBTITLE} truncate`}>{subtitle}</span>
        </div>
        {add}
      </div>
      {empty ? <p className="px-4 py-8 text-[0.9375rem] text-faint">{empty}</p> : <ul className="flex flex-col">{children}</ul>}
      {more > 0 && (
        <Link
          href={href}
          className="mt-auto self-start rounded-lg px-4 py-2 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground"
        >
          {more} more
        </Link>
      )}
    </section>
  );
}

export function TodayTodos({
  items,
  more,
  subtitle,
  today,
  tomorrow,
}: {
  items: Todo[];
  more: number;
  subtitle: ReactNode;
  today: string;
  tomorrow: string;
}) {
  const { todos, row } = useTodoRows(items, today, tomorrow);
  return (
    <ListCard
      href="/todo"
      title="Todo"
      subtitle={subtitle}
      add={<QuickAdd kind="todo" compact />}
      more={more}
      empty={todos.length === 0 ? "Nothing to do. Press N to add something." : null}
    >
      {todos.map((todo) => row(todo, undefined, true))}
    </ListCard>
  );
}

export function TodayReminders({
  items,
  more,
  subtitle,
  today,
  tomorrow,
  now,
}: {
  items: Reminder[];
  more: number;
  subtitle: ReactNode;
  today: string;
  tomorrow: string;
  now: string;
}) {
  const { reminders, row } = useReminderRows(items, today, tomorrow, now);
  return (
    <ListCard
      href="/reminders"
      title="Reminders"
      subtitle={subtitle}
      add={<QuickAdd kind="reminder" compact />}
      more={more}
      empty={reminders.length === 0 ? "Nothing to remember. Press R to add one." : null}
    >
      {reminders.map((reminder) => row(reminder, undefined, true))}
    </ListCard>
  );
}

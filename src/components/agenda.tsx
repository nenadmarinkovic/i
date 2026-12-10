import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { addDays, localDay, startOfDay } from "@/lib/dates";
import { reminders } from "@/lib/reminders";
import { todos } from "@/lib/todos";
import { cn } from "@/lib/utils";
import { clockNow, isOverdue, whenLabel } from "@/lib/when";

function Group({
  label,
  href,
  tone,
  count,
  children,
}: {
  label: string;
  href: string;
  tone?: "signal";
  count?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Link
        href={href}
        className="group/group -m-1 flex items-center justify-between rounded-md p-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
      >
        <span
          className={cn(
            "eyebrow transition-colors group-hover/group:text-muted-foreground",
            tone === "signal" && "text-signal group-hover/group:text-signal",
          )}
        >
          {label}
        </span>
        <span className="inline-flex items-center gap-1 text-xs text-faint tabular-nums transition-colors group-hover/group:text-foreground">
          {count}
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            size={13}
            strokeWidth={2}
            className="transition-transform duration-200 group-hover/group:translate-x-0.5"
          />
        </span>
      </Link>
      <ul className="flex flex-col">{children}</ul>
    </div>
  );
}

function Row({
  text,
  aside,
  tone,
}: {
  text: string;
  aside?: string;
  tone?: "signal";
}) {
  return (
    <li className="flex items-baseline gap-4 border-b border-border/60 py-2.5 last:border-b-0">
      <span
        aria-hidden
        className={cn(
          "size-1.5 shrink-0 -translate-y-0.5 rounded-full",
          tone === "signal" ? "bg-signal" : "bg-foreground/20",
        )}
      />
      <span className="min-w-0 flex-1 text-[1.0625rem] leading-snug text-pretty">
        {text}
      </span>
      {aside && (
        <span
          className={cn(
            "shrink-0 text-sm tabular-nums",
            tone === "signal"
              ? "font-medium text-signal"
              : "text-muted-foreground",
          )}
        >
          {aside}
        </span>
      )}
    </li>
  );
}

export async function Agenda() {
  await connection();

  const now = new Date();
  const dayStart = startOfDay(now);
  const today = localDay(now);
  const tomorrow = localDay(addDays(now, 1));
  const time = clockNow(now);

  const openReminders = reminders(dayStart).filter((r) => !r.done);
  const overdue = openReminders.filter((r) => isOverdue(r, today, time));
  const scheduled = openReminders.filter(
    (r) => r.day === today && !isOverdue(r, today, time),
  );
  const upcoming = openReminders.filter((r) => r.day > today);
  const allTodos = todos(dayStart);
  const openTodos = allTodos.filter((t) => !t.done);
  const doneTodos = allTodos.length - openTodos.length;

  if (
    overdue.length + scheduled.length + openTodos.length + upcoming.length ===
    0
  ) {
    return (
      <p className="text-[0.9375rem] text-faint">
        A clear day. Nothing scheduled and nothing to do.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {overdue.length > 0 && (
        <Group
          label="Overdue"
          href="/reminders"
          tone="signal"
          count={String(overdue.length)}
        >
          {overdue.map((r) => (
            <Row
              key={r.id}
              text={r.text}
              aside={whenLabel(r.day, r.time, today)}
              tone="signal"
            />
          ))}
        </Group>
      )}
      {scheduled.length > 0 && (
        <Group
          label="Scheduled"
          href="/reminders"
          count={String(scheduled.length)}
        >
          {scheduled.map((r) => (
            <Row key={r.id} text={r.text} aside={r.time ?? "Anytime"} />
          ))}
        </Group>
      )}
      <Group
        label="To do"
        href="/todo"
        count={
          openTodos.length > 0
            ? `${openTodos.length} open${doneTodos > 0 ? ` · ${doneTodos} done` : ""}`
            : undefined
        }
      >
        {openTodos.length > 0 ? (
          openTodos.map((t) => <Row key={t.id} text={t.text} />)
        ) : (
          <li className="py-2.5 text-[0.9375rem] text-faint">
            {doneTodos > 0 ? "All done for today." : "Nothing on the list."}
          </li>
        )}
      </Group>
      {upcoming.length > 0 && (
        <Group
          label="Coming up"
          href="/reminders"
          count={upcoming.length > 3 ? `${upcoming.length}` : undefined}
        >
          {upcoming.slice(0, 3).map((r) => (
            <Row
              key={r.id}
              text={r.text}
              aside={
                r.day === tomorrow
                  ? `Tomorrow${r.time ? ` ${r.time}` : ""}`
                  : whenLabel(r.day, r.time, today)
              }
            />
          ))}
        </Group>
      )}
    </div>
  );
}

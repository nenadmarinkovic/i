"use client";

import { PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState, useTransition, type ReactNode } from "react";

import { markContactedAction } from "@/app/actions";
import { PersonDialog, type Person } from "@/components/person-dialog";
import { pill } from "@/components/pill";
import { cn } from "@/lib/utils";

type Overdue = Person & { since: number | null };
type Birthday = Person & { date: string; inDays: number };

function ago(days: number) {
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  if (days < 365) return `${Math.round(days / 30)} months ago`;
  const years = Math.round(days / 365);
  return years === 1 ? "a year ago" : `${years} years ago`;
}

function when(date: string, inDays: number) {
  if (inDays === 0) return "today";
  if (inDays === 1) return "tomorrow";
  const label = new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  return `${label} · in ${inDays} days`;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-sm font-normal text-muted-foreground">{title}</h3>
      <ul className="flex flex-col">{children}</ul>
    </div>
  );
}

function Row({
  person,
  detail,
  highlight,
  action,
  onEdit,
}: {
  person: Person;
  detail: string;
  highlight?: boolean;
  action?: { label: string; run: () => void; pending: boolean };
  onEdit: () => void;
}) {
  return (
    <li className="flex items-center gap-3 py-1.5">
      <button
        type="button"
        onClick={onEdit}
        className="flex min-w-0 flex-1 items-baseline gap-3 text-left outline-none transition-opacity duration-200 hover:opacity-70 focus-visible:underline"
      >
        <span className="shrink-0 text-[1.0625rem] font-medium">{person.name}</span>
        <span className={cn("min-w-0 truncate", highlight ? "text-signal" : "text-muted-foreground")}>{detail}</span>
      </button>
      {action && (
        <button type="button" onClick={action.run} disabled={action.pending} className={pill.tag}>
          {action.label}
        </button>
      )}
    </li>
  );
}

export function PeopleBoard({
  today,
  everyone,
  total,
  followUps,
  overdue,
  birthdays,
}: {
  today: string;
  everyone: Person[];
  total: number;
  followUps: Person[];
  overdue: Overdue[];
  birthdays: Birthday[];
}) {
  const [editor, setEditor] = useState<{ person: Person | null; key: number; open: boolean }>({
    person: null,
    key: 0,
    open: false,
  });
  const [showAll, setShowAll] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function edit(person: Person | null) {
    setEditor((current) => ({ person, key: current.key + 1, open: true }));
  }

  function contacted(id: string) {
    setPendingId(id);
    startTransition(async () => {
      await markContactedAction(id);
      setPendingId(null);
    });
  }

  const nothingDue = followUps.length === 0 && overdue.length === 0 && birthdays.length === 0;

  return (
    <div className="flex flex-col gap-6">
      {total === 0 ? (
        <p className="max-w-md text-pretty text-muted-foreground">
          Not an address book. Add the few people you want to keep up with: who to get back to, who to call more often,
          whose birthday is coming.
        </p>
      ) : nothingDue ? (
        <p className="text-muted-foreground">Nobody to get back to and no birthdays in the next 30 days.</p>
      ) : null}

      {followUps.length > 0 && (
        <Group title="Get back to">
          {followUps.map((p) => (
            <Row
              key={p.id}
              person={p}
              detail={p.followUp!}
              action={{ label: "Done", run: () => contacted(p.id), pending: pendingId === p.id }}
              onEdit={() => edit(p)}
            />
          ))}
        </Group>
      )}

      {overdue.length > 0 && (
        <Group title="Not in a while">
          {overdue.map((p) => (
            <Row
              key={p.id}
              person={p}
              detail={p.since === null ? "no contact logged" : ago(p.since)}
              action={{ label: "Talked today", run: () => contacted(p.id), pending: pendingId === p.id }}
              onEdit={() => edit(p)}
            />
          ))}
        </Group>
      )}

      {birthdays.length > 0 && (
        <Group title="Birthdays">
          {birthdays.map((p) => (
            <Row
              key={p.id}
              person={p}
              detail={when(p.date, p.inDays)}
              highlight={p.inDays <= 1}
              onEdit={() => edit(p)}
            />
          ))}
        </Group>
      )}

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => edit(null)} className={cn(pill.outline, "h-8 px-3.5")}>
            <HugeiconsIcon icon={PlusSignIcon} size={15} strokeWidth={2} />
            Add person
          </button>
          {total > 0 && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
              className={cn(pill.ghost, "h-8")}
            >
              {showAll ? "Hide everyone" : `Everyone · ${total}`}
            </button>
          )}
        </div>
        {showAll && (
          <div className="flex flex-wrap gap-2 animate-in fade-in slide-in-from-top-1 duration-200">
            {everyone.map((p) => (
              <button key={p.id} type="button" onClick={() => edit(p)} className={pill.tag}>
                {p.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <PersonDialog
        key={editor.key}
        open={editor.open}
        person={editor.person}
        today={today}
        onClose={() => setEditor((current) => ({ ...current, open: false }))}
      />
    </div>
  );
}

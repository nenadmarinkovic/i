"use client";

import { format } from "date-fns";

import { capitalize } from "@/lib/dates";
import {
  dayLabel,
  describe,
  localDay,
  text,
  type Entry,
  type Row,
} from "@/lib/db-records";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

function Line({
  record,
  selected,
  onSelect,
}: {
  record: Entry;
  selected: boolean;
  onSelect: () => void;
}) {
  const details = record.details.filter(Boolean);
  return (
    <li className="group/item">
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className={cn(
          "relative flex w-full items-baseline gap-4 rounded-xl px-4 py-3 text-left outline-none transition-colors after:pointer-events-none after:absolute after:right-4 after:bottom-0 after:left-20 after:h-px after:bg-border/60 group-last/item:after:hidden hover:bg-muted/60 hover:after:opacity-0 focus-visible:ring-3 focus-visible:ring-ring/35",
          selected && "bg-muted after:opacity-0 hover:bg-muted",
        )}
      >
        <span
          className="w-12 shrink-0 text-[0.8125rem] text-faint tabular-nums"
          suppressHydrationWarning
        >
          {record.time ? format(new Date(record.time), "HH:mm") : ""}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-2">
            {record.tone && record.tone !== "done" && (
              <span
                aria-hidden
                className={cn(
                  "size-1.5 shrink-0 rounded-full",
                  record.tone === "live"
                    ? "animate-pulse bg-emerald-500 motion-reduce:animate-none"
                    : "bg-signal",
                )}
              />
            )}
            <span
              className={cn(
                "truncate text-[0.9375rem]",
                record.tone === "done" &&
                  "text-muted-foreground line-through decoration-faint",
              )}
            >
              {record.title}
            </span>
          </span>
          {details.length > 0 && (
            <span
              className="truncate text-[0.8125rem] text-muted-foreground"
              suppressHydrationWarning
            >
              {details.map((detail, i) => (
                <span key={i}>
                  {i > 0 && <span className="text-faint"> · </span>}
                  {detail}
                </span>
              ))}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

function Settings({
  rows,
  selected,
  onSelect,
}: {
  rows: Row[];
  selected: number | null;
  onSelect: (index: number) => void;
}) {
  return (
    <ul className="-mx-4 flex flex-col">
      {rows.map((row, index) => (
        <li key={text(row.key)}>
          <button
            type="button"
            onClick={() => onSelect(index)}
            aria-pressed={selected === index}
            className={cn(
              "flex w-full items-baseline justify-between gap-6 rounded-xl px-4 py-3 text-left outline-none transition-colors hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/35",
              selected === index && "bg-muted hover:bg-muted",
            )}
          >
            <span className="text-[0.9375rem]">
              {capitalize(text(row.key).replaceAll("_", " "))}
            </span>
            <span className="truncate text-[0.9375rem] text-muted-foreground tabular-nums">
              {text(row.value)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Records({
  table,
  rows,
  selected,
  onSelect,
}: {
  table: string;
  rows: Row[];
  selected: number | null;
  onSelect: (index: number) => void;
}) {
  const now = useNow(60_000);
  if (table === "settings")
    return <Settings rows={rows} selected={selected} onSelect={onSelect} />;

  const groups: { key: string; items: { record: Entry; index: number }[] }[] =
    [];
  rows.forEach((row, index) => {
    const record = describe(table, row, now ?? null);
    const key = record.time ? localDay(record.time) : "undated";
    const last = groups.at(-1);
    if (last?.key === key) last.items.push({ record, index });
    else groups.push({ key, items: [{ record, index }] });
  });

  return (
    <div className="flex flex-col gap-8">
      {groups.map((group) => (
        <section key={group.key} className="flex flex-col gap-1">
          <h3
            className="flex items-baseline gap-2 text-sm font-medium"
            suppressHydrationWarning
          >
            {group.key === "undated" ? "No date" : dayLabel(group.key)}
            <span className="font-normal text-faint tabular-nums">
              {group.items.length}
            </span>
          </h3>
          <ul className="-mx-4 flex flex-col">
            {group.items.map(({ record, index }) => (
              <Line
                key={index}
                record={record}
                selected={selected === index}
                onSelect={() => onSelect(index)}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

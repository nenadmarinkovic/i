"use client";

import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  Cancel01Icon,
  Copy01Icon,
  Database02Icon,
  RefreshIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { format, formatDistanceToNowStrict, isThisYear } from "date-fns";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Records } from "@/components/db-records";
import { recordTime } from "@/lib/db-records";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ViewTabs } from "@/components/view-tabs";
import type { Cell, Column, Snapshot, TableDump } from "@/lib/inspect";
import { useMounted } from "@/lib/use-now";
import { cn } from "@/lib/utils";

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type Row = Record<string, Cell>;
type Kind = "id" | "date" | "day" | "bool" | "number" | "text";
type Sort = { key: string; dir: 1 | -1 } | null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const FLAG = /^(completed|running|done|is_|has_)/;

const ABOUT: Record<string, string> = {
  tasks: "Your to-dos",
  notes: "Sticky notes",
  focus_sessions: "Focus timer runs",
  scroll_sessions: "Time on tracked sites",
  commands: "Requests sent to the Mac app",
  sessions: "Sign-ins",
  settings: "Goals and preferences",
};

const FIRST = ["tasks", "notes", "focus_sessions", "scroll_sessions"];

function human(name: string) {
  const text = name.replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function kindOf(column: Column, rows: Row[]): Kind {
  const values = rows.map((r) => r[column.name]).filter((v) => v !== null);
  if (values.length === 0) return "text";
  if (values.every((v) => typeof v === "number")) {
    return FLAG.test(column.name) && values.every((v) => v === 0 || v === 1) ? "bool" : "number";
  }
  const strings = values.filter((v): v is string => typeof v === "string");
  if (strings.length !== values.length) return "text";
  if (strings.every((v) => UUID.test(v))) return "id";
  if (strings.every((v) => ISO.test(v))) return "date";
  if (strings.every((v) => DAY.test(v))) return "day";
  return "text";
}

function when(value: string) {
  const date = new Date(value);
  return format(date, isThisYear(date) ? "d MMM, HH:mm" : "d MMM yyyy, HH:mm");
}

function day(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return format(date, isThisYear(date) ? "EEE d MMM" : "EEE d MMM yyyy");
}

function compare(a: Cell, b: Cell) {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied((c) => (c === key ? null : c)), 1200);
  };
  return { copied, copy };
}

function Value({ value, kind, full = false }: { value: Cell; kind: Kind; full?: boolean }) {
  if (value === null) return <span className="text-faint">—</span>;
  if (kind === "bool")
    return (
      <span
        className={cn(
          "inline-flex h-5 items-center rounded-full px-2 text-xs font-medium",
          value ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400" : "bg-muted text-muted-foreground",
        )}
      >
        {value ? "Yes" : "No"}
      </span>
    );
  if (kind === "number") return <span className="tabular-nums">{value}</span>;
  if (kind === "id") {
    const text = String(value);
    return <span className="font-mono text-[0.8125rem] text-muted-foreground">{full ? text : text.slice(0, 8)}</span>;
  }
  if (kind === "date")
    return (
      <span className="tabular-nums" suppressHydrationWarning>
        {when(String(value))}
      </span>
    );
  if (kind === "day")
    return (
      <span className="tabular-nums" suppressHydrationWarning>
        {day(String(value))}
      </span>
    );
  return <span className={cn(full ? "whitespace-pre-wrap wrap-break-word" : "line-clamp-2")}>{String(value)}</span>;
}

function Grid({
  table,
  rows,
  kinds,
  sort,
  onSort,
  selected,
  onSelect,
}: {
  table: TableDump;
  rows: Row[];
  kinds: Map<string, Kind>;
  sort: Sort;
  onSort: (key: string) => void;
  selected: number | null;
  onSelect: (index: number) => void;
}) {
  const columns = [...table.columns].sort(
    (a, b) => Number(kinds.get(a.name) === "id") - Number(kinds.get(b.name) === "id"),
  );
  return (
    <div className="-mx-3 overflow-x-auto px-3 pb-2">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            {columns.map((c) => {
              const active = sort?.key === c.name;
              const right = kinds.get(c.name) === "number";
              return (
                <th
                  key={c.name}
                  scope="col"
                  aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : undefined}
                  className={cn("h-9 px-3 font-normal whitespace-nowrap", right ? "text-right" : "text-left")}
                >
                  <button
                    type="button"
                    onClick={() => onSort(c.name)}
                    title={`${c.type.toLowerCase() || "any"}${c.pk ? " · primary key" : ""}`}
                    className={cn(
                      "-mx-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/35",
                      active ? "font-medium text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {human(c.name)}
                    <HugeiconsIcon
                      icon={active && sort.dir === -1 ? ArrowDown01Icon : ArrowUp01Icon}
                      size={12}
                      strokeWidth={2}
                      className={cn("transition-opacity", active ? "opacity-100" : "opacity-0")}
                    />
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={index}
              onClick={() => onSelect(index)}
              aria-selected={selected === index}
              className={cn(
                "group/row cursor-pointer transition-colors [&>td:first-child]:rounded-l-xl [&>td:last-child]:rounded-r-xl",
                selected === index ? "bg-muted" : "hover:bg-muted/60",
              )}
            >
              {columns.map((c) => {
                const kind = kinds.get(c.name) ?? "text";
                return (
                  <td
                    key={c.name}
                    className={cn(
                      "px-3 py-2.5 align-top",
                      kind === "text" ? "max-w-104 min-w-40" : "whitespace-nowrap",
                      kind === "number" && "text-right",
                    )}
                  >
                    <Value value={row[c.name]} kind={kind} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Inspector({
  table,
  row,
  kinds,
  position,
  total,
  onMove,
  onClose,
}: {
  table: TableDump;
  row: Row;
  kinds: Map<string, Kind>;
  position: number;
  total: number;
  onMove: (step: number) => void;
  onClose: () => void;
}) {
  const { copied, copy } = useCopy();
  const mounted = useMounted();
  return (
    <aside className="flex min-w-0 flex-col gap-5 xl:sticky xl:top-24 xl:max-h-[calc(100svh-8rem)] xl:overflow-y-auto scrollbar-stable">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium">
          Row {position + 1} <span className="font-normal text-faint">of {total}</span>
        </p>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" onClick={() => onMove(-1)} disabled={position === 0} aria-label="Previous row" title="Previous (↑)" className="rounded-full">
            <HugeiconsIcon icon={ArrowUp01Icon} size={16} strokeWidth={2} />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => onMove(1)} disabled={position === total - 1} aria-label="Next row" title="Next (↓)" className="rounded-full">
            <HugeiconsIcon icon={ArrowDown01Icon} size={16} strokeWidth={2} />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close" title="Close (Esc)" className="rounded-full">
            <HugeiconsIcon icon={Cancel01Icon} size={15} strokeWidth={2} />
          </Button>
        </div>
      </div>
      <dl className="flex flex-col gap-4">
        {table.columns.map((c) => {
          const value = row[c.name];
          const kind = kinds.get(c.name) ?? "text";
          const text = value === null ? "" : String(value);
          return (
            <div key={c.name} className="group/field flex min-w-0 flex-col gap-1">
              <dt className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {human(c.name)}
                  {c.pk && <span className="text-faint"> · key</span>}
                </span>
                {value !== null && (
                  <button
                    type="button"
                    onClick={() => copy(c.name, text)}
                    className="inline-flex items-center gap-1 rounded-md px-1 text-faint opacity-0 outline-none transition-opacity group-hover/field:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/35"
                  >
                    <HugeiconsIcon icon={Copy01Icon} size={12} strokeWidth={2} />
                    {copied === c.name ? "Copied" : "Copy"}
                  </button>
                )}
              </dt>
              <dd className="min-w-0 text-sm wrap-break-word">
                <Value value={value} kind={kind} full />
                {kind === "date" && value !== null && mounted && (
                  <span className="block text-xs text-faint">
                    {formatDistanceToNowStrict(new Date(text), { addSuffix: true })} · {text}
                  </span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </aside>
  );
}

function parsed(value: string): Json | undefined {
  const t = value.trim();
  if (!(t.startsWith("{") || t.startsWith("["))) return undefined;
  try {
    return JSON.parse(t) as Json;
  } catch {
    return undefined;
  }
}

function Primitive({ value }: { value: Json }) {
  if (value === null) return <span className="text-faint">null</span>;
  if (typeof value === "string") return <span className="break-all text-emerald-700 dark:text-emerald-400">&quot;{value}&quot;</span>;
  if (typeof value === "number") return <span className="text-sky-700 tabular-nums dark:text-sky-400">{value}</span>;
  return <span className="text-violet-700 dark:text-violet-400">{String(value)}</span>;
}

function Key({ name }: { name?: string }) {
  if (name === undefined) return null;
  return <span className="text-muted-foreground">{name}:</span>;
}

function Node({ name, value, depth, open }: { name?: string; value: Json; depth: number; open: number }) {
  const nested = typeof value === "string" ? parsed(value) : undefined;
  const node = nested ?? value;
  if (node === null || typeof node !== "object") {
    return (
      <div className="flex gap-2 py-0.5 pl-5">
        <Key name={name} />
        <Primitive value={node} />
      </div>
    );
  }
  const entries: Array<[string, Json]> = Array.isArray(node)
    ? node.map((v, i) => [String(i), v])
    : Object.entries(node);
  const summary = Array.isArray(node) ? `[${entries.length}]` : `{${entries.length}}`;
  return (
    <Collapsible defaultOpen={depth < open}>
      <CollapsibleTrigger className="group/node -mx-1 flex w-full items-center gap-1 rounded-md px-1 py-0.5 text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/35">
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          size={14}
          strokeWidth={2}
          className="shrink-0 text-faint transition-transform duration-150 group-data-panel-open/node:rotate-90"
        />
        <span className="flex gap-2">
          <Key name={name} />
          <span className="text-faint">
            {summary}
            {nested !== undefined && " json"}
          </span>
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className="ml-1.75 pl-3">
        {entries.length === 0 ? (
          <div className="py-0.5 pl-5 text-faint">empty</div>
        ) : (
          entries.map(([k, v]) => <Node key={k} name={k} value={v} depth={depth + 1} open={open} />)
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

function Tree({ value }: { value: Json }) {
  const text = useMemo(() => JSON.stringify(value, null, 2), [value]);
  const [open, setOpen] = useState(2);
  const [generation, setGeneration] = useState(0);
  const { copied, copy } = useCopy();
  const expand = (depth: number) => {
    setOpen(depth);
    setGeneration((g) => g + 1);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1">
        <Button variant="ghost" size="sm" className="rounded-full" onClick={() => expand(99)}>
          Expand all
        </Button>
        <Button variant="ghost" size="sm" className="rounded-full" onClick={() => expand(1)}>
          Collapse
        </Button>
        <Button variant="ghost" size="sm" className="ml-auto rounded-full" onClick={() => copy("json", text)}>
          <HugeiconsIcon icon={Copy01Icon} strokeWidth={2} data-icon="inline-start" />
          {copied === "json" ? "Copied" : "Copy JSON"}
        </Button>
      </div>
      <div key={generation} className="font-mono text-xs leading-relaxed">
        <Node value={value} depth={0} open={open} />
      </div>
    </div>
  );
}

export function DbBrowser({ snapshot, limit }: { snapshot: Snapshot; limit: number }) {
  const router = useRouter();
  const mounted = useMounted();
  const [refreshing, startRefresh] = useTransition();
  const tables = useMemo(
    () =>
      [...snapshot.tables].sort((a, b) => {
        const ia = FIRST.indexOf(a.name);
        const ib = FIRST.indexOf(b.name);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.name.localeCompare(b.name);
      }),
    [snapshot.tables],
  );
  const [name, setName] = useState(tables[0]?.name ?? "");
  const [view, setView] = useState<"list" | "table" | "json">("list");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>(null);
  const [selected, setSelected] = useState<number | null>(null);

  const table = tables.find((t) => t.name === name) ?? tables[0];
  const kinds = useMemo(
    () => new Map(table?.columns.map((c) => [c.name, kindOf(c, table.rows)]) ?? []),
    [table],
  );
  const q = query.trim().toLowerCase();
  const rows = useMemo(() => {
    if (!table) return [];
    const found = q
      ? table.rows.filter((r) => Object.values(r).some((v) => v !== null && String(v).toLowerCase().includes(q)))
      : table.rows;
    if (sort) return [...found].sort((a, b) => compare(a[sort.key], b[sort.key]) * sort.dir);
    if (view !== "list" || table.name === "settings") return found;
    const times = new Map(found.map((r) => [r, recordTime(table.name, r)]));
    return [...found].sort((a, b) => compare(times.get(b) ?? null, times.get(a) ?? null) || 0);
  }, [table, q, sort, view]);
  const row = selected !== null ? rows[selected] : undefined;

  const pick = (next: string) => {
    setName(next);
    setSort(null);
    setSelected(null);
    setQuery("");
  };

  useEffect(() => {
    if (selected === null) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable=true]")) return;
      if (event.key === "Escape") setSelected(null);
      else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setSelected((s) => (s === null ? s : Math.min(rows.length - 1, Math.max(0, s + step))));
      } else return;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, rows.length]);

  const totalRows = snapshot.tables.reduce((sum, t) => sum + t.count, 0);

  return (
    <div className="grid min-w-0 gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
      <nav aria-label="Tables" className="flex min-w-0 flex-col gap-6 lg:sticky lg:top-24 lg:self-start">
        <div className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2 text-[1.375rem] leading-none font-medium tracking-[-0.02em]">
            Database
          </h1>
          <p className="text-xs text-muted-foreground tabular-nums">
            {formatBytes(snapshot.size)} · {totalRows} rows · {mounted ? format(new Date(snapshot.at), "HH:mm:ss") : ""}
          </p>
        </div>
        <ul className="-mx-2 flex gap-1 overflow-x-auto scrollbar-none lg:flex-col lg:overflow-visible">
          {tables.map((t) => (
            <li key={t.name} className="shrink-0">
              <button
                type="button"
                onClick={() => pick(t.name)}
                aria-current={t.name === table?.name ? "true" : undefined}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/35",
                  t.name === table?.name ? "bg-muted" : "hover:bg-muted/60",
                )}
              >
                <HugeiconsIcon icon={Database02Icon} size={16} strokeWidth={1.75} className="shrink-0 text-faint max-lg:hidden" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{human(t.name)}</span>
                  <span className="truncate text-xs text-faint max-lg:hidden">{ABOUT[t.name] ?? t.name}</span>
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">{t.count}</span>
              </button>
            </li>
          ))}
        </ul>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 self-start rounded-full text-muted-foreground"
          disabled={refreshing}
          onClick={() => startRefresh(() => router.refresh())}
        >
          <HugeiconsIcon icon={RefreshIcon} strokeWidth={2} data-icon="inline-start" className={cn(refreshing && "animate-spin")} />
          Refresh
        </Button>
      </nav>

      {table ? (
        <section aria-labelledby="db-table" className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 id="db-table" className="text-[1.375rem] leading-none font-bold tracking-[-0.02em]">
                {human(table.name)}
              </h2>
              <p className="text-sm text-muted-foreground tabular-nums">
                {ABOUT[table.name] ? `${ABOUT[table.name]} · ` : ""}
                {q ? `${rows.length} of ${table.count}` : table.count} {table.count === 1 ? "row" : "rows"}
                {table.count > limit && ` · first ${limit} loaded`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <HugeiconsIcon icon={Search01Icon} size={15} strokeWidth={1.75} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSelected(null);
                  }}
                  placeholder={`Search ${human(table.name).toLowerCase()}`}
                  aria-label="Search rows"
                  className="h-8 w-56 rounded-full border border-border bg-card pr-3 pl-8 text-[0.8125rem] outline-none placeholder:text-faint focus-visible:ring-3 focus-visible:ring-ring/30"
                />
              </div>
              <ViewTabs
                id="db-view"
                label="View"
                value={view}
                onChange={(next) => {
                  setView(next);
                  setSelected(null);
                }}
                dense
                tabs={[
                  { value: "list", label: "List" },
                  { value: "table", label: "Table" },
                  { value: "json", label: "JSON" },
                ]}
              />
            </div>
          </div>

          {view === "json" ? (
            <Tree value={rows as Json} />
          ) : rows.length === 0 ? (
            <p className="py-10 text-sm text-faint">{q ? `Nothing matches “${query.trim()}”.` : "This table is empty."}</p>
          ) : (
            <div className={cn("grid min-w-0 gap-8", row && "xl:grid-cols-[minmax(0,1fr)_20rem]")}>
              {view === "list" ? (
                <Records
                  table={table.name}
                  rows={rows}
                  selected={selected}
                  onSelect={(index) => setSelected((s) => (s === index ? null : index))}
                />
              ) : (
              <Grid
                table={table}
                rows={rows}
                kinds={kinds}
                sort={sort}
                onSort={(key) => {
                  setSelected(null);
                  setSort((s) => (s?.key !== key ? { key, dir: 1 } : s.dir === 1 ? { key, dir: -1 } : null));
                }}
                selected={selected}
                onSelect={(index) => setSelected((s) => (s === index ? null : index))}
              />
              )}
              {row && selected !== null && (
                <Inspector
                  table={table}
                  row={row}
                  kinds={kinds}
                  position={selected}
                  total={rows.length}
                  onMove={(step) => setSelected(Math.min(rows.length - 1, Math.max(0, selected + step)))}
                  onClose={() => setSelected(null)}
                />
              )}
            </div>
          )}
        </section>
      ) : (
        <p className="text-sm text-faint">No tables yet.</p>
      )}
    </div>
  );
}

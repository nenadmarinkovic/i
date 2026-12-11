"use client";

import { ArrowRight01Icon, Copy01Icon, RefreshIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { format } from "date-fns";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Cell, Snapshot, TableDump } from "@/lib/inspect";
import { useMounted } from "@/lib/use-now";
import { cn } from "@/lib/utils";

const ALL = "__all";

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function filter(table: TableDump, query: string): TableDump {
  if (!query) return table;
  return {
    ...table,
    rows: table.rows.filter((r) =>
      Object.values(r).some((v) => v !== null && String(v).toLowerCase().includes(query)),
    ),
  };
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

function Id({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title={copied ? "Copied" : `${value} · click to copy`}
      className="rounded px-1 -mx-1 text-faint outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/35"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
    >
      {copied ? "copied" : value.slice(0, 6)}
    </button>
  );
}

function Value({ value }: { value: Cell }) {
  if (value === null) return <span className="text-faint/60">—</span>;
  if (typeof value === "number") return <span className="tabular-nums">{value}</span>;
  if (UUID.test(value)) return <Id value={value} />;
  if (ISO.test(value)) {
    const date = new Date(value);
    return (
      <span title={value} className="tabular-nums" suppressHydrationWarning>
        {format(date, "d MMM HH:mm:ss")}
      </span>
    );
  }
  return <>{value}</>;
}

function Grid({ table, limit }: { table: TableDump; limit: number }) {
  if (table.rows.length === 0) return <p className="text-sm text-faint">No rows</p>;
  const numeric = new Set(
    table.columns
      .filter((c) => table.rows.every((r) => r[c.name] === null || typeof r[c.name] === "number"))
      .map((c) => c.name),
  );
  return (
    <div className="-mx-2 flex flex-col gap-3">
      <Table className="text-[0.8125rem]">
        <TableHeader className="[&_tr]:border-0">
          <TableRow className="border-0 hover:bg-transparent">
            {table.columns.map((c) => (
              <TableHead
                key={c.name}
                title={`${c.type.toLowerCase() || "any"}${c.pk ? " · primary key" : ""}${c.notnull ? " · not null" : ""}`}
                className={cn(
                  "h-8 text-xs font-normal text-muted-foreground",
                  numeric.has(c.name) && "text-right",
                  c.pk && "text-faint",
                )}
              >
                {c.name.replaceAll("_", " ")}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.map((row, i) => (
            <TableRow key={i} className="border-0 hover:bg-hover">
              {table.columns.map((c) => {
                const v = row[c.name];
                const long = typeof v === "string" && !UUID.test(v) && !ISO.test(v);
                return (
                  <TableCell
                    key={c.name}
                    title={long ? String(v) : undefined}
                    className={cn(
                      "py-1.5 text-xs first:rounded-l-md last:rounded-r-md",
                      long && "max-w-72 truncate",
                      numeric.has(c.name) && "text-right",
                      typeof v === "string" && UUID.test(v) && "font-mono",
                    )}
                  >
                    <Value value={v} />
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {table.count > limit && (
        <p className="px-2 text-xs text-faint">
          Showing first {limit} of {table.count} rows
        </p>
      )}
    </div>
  );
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
  const array = Array.isArray(node);
  const summary = array ? `[${entries.length}]` : `{${entries.length}}`;
  return (
    <Collapsible defaultOpen={depth < open}>
      <CollapsibleTrigger className="group/node -mx-1 flex w-full items-center gap-1 rounded-md px-1 py-0.5 text-left outline-none hover:bg-hover focus-visible:ring-3 focus-visible:ring-ring/35">
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          size={14}
          strokeWidth={2}
          className="shrink-0 text-faint transition-transform duration-150 group-data-[panel-open]/node:rotate-90"
        />
        <span className="flex gap-2">
          <Key name={name} />
          <span className="text-faint">
            {summary}
            {nested !== undefined && " json"}
          </span>
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className="ml-[0.4375rem] pl-3">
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
  const [open, setOpen] = useState(1);
  const [generation, setGeneration] = useState(0);
  const [copied, setCopied] = useState(false);
  const expand = (depth: number) => {
    setOpen(depth);
    setGeneration((g) => g + 1);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1">
        <Button variant="ghost" size="sm" onClick={() => expand(99)}>
          Expand all
        </Button>
        <Button variant="ghost" size="sm" onClick={() => expand(1)}>
          Collapse
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          <HugeiconsIcon icon={Copy01Icon} strokeWidth={2} data-icon="inline-start" />
          {copied ? "Copied" : "Copy JSON"}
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
  const [selected, setSelected] = useState<string>(ALL);
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const visible = (selected === ALL ? snapshot.tables : snapshot.tables.filter((t) => t.name === selected)).map((t) =>
    filter(t, q),
  );
  const totalRows = snapshot.tables.reduce((sum, t) => sum + t.count, 0);
  const json: Json =
    selected === ALL ? Object.fromEntries(visible.map((t) => [t.name, t.rows])) : (visible[0]?.rows ?? []);

  return (
    <div className="flex min-w-0 flex-col gap-8">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h1 className="text-[0.9375rem] font-medium">Database</h1>
        <p className="text-sm text-muted-foreground tabular-nums">
          {snapshot.tables.length} tables · {totalRows} rows · {formatBytes(snapshot.size)} · updated{" "}
          <span>{mounted ? format(new Date(snapshot.at), "HH:mm:ss") : ""}</span>
        </p>
      </header>

      <Tabs value={selected} onValueChange={(v) => setSelected(String(v))}>
        <div className="-mx-1 overflow-x-auto scrollbar-none px-1 pb-1.5">
          <TabsList variant="line" aria-label="Tables">
            {[{ name: ALL, count: totalRows }, ...snapshot.tables].map((t) => (
              <TabsTrigger key={t.name} value={t.name} className="flex-none px-2">
                {t.name === ALL ? "All" : t.name}
                <span className="text-xs font-normal text-faint tabular-nums">{t.count}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>

      <Tabs defaultValue="table" className="gap-6">
        <div className="flex flex-wrap items-center gap-3">
          <TabsList>
            <TabsTrigger value="table" className="px-3">
              Table
            </TabsTrigger>
            <TabsTrigger value="json" className="px-3">
              JSON
            </TabsTrigger>
          </TabsList>
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter rows"
            aria-label="Filter rows"
            className="h-8 max-w-60"
          />
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            disabled={refreshing}
            onClick={() => startRefresh(() => router.refresh())}
          >
            <HugeiconsIcon
              icon={RefreshIcon}
              strokeWidth={2}
              data-icon="inline-start"
              className={cn(refreshing && "animate-spin")}
            />
            Refresh
          </Button>
        </div>

        <TabsContent value="table" className="flex flex-col gap-12">
          {visible.map((t) => (
            <section key={t.name} aria-labelledby={`table-${t.name}`} className="flex min-w-0 flex-col gap-4">
              {selected === ALL && (
                <div className="flex items-baseline justify-between gap-4">
                  <h2 id={`table-${t.name}`} className="eyebrow">
                    {t.name}
                  </h2>
                  <span className="text-xs text-faint tabular-nums">
                    {q ? `${t.rows.length} of ${t.count}` : t.count} rows
                  </span>
                </div>
              )}
              <Grid table={t} limit={limit} />
            </section>
          ))}
        </TabsContent>

        <TabsContent value="json">
          <Tree value={json} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

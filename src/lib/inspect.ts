import "server-only";

import { db } from "./db";

export type Cell = string | number | null;

export type Column = { name: string; type: string; pk: boolean; notnull: boolean };

export type TableDump = {
  name: string;
  count: number;
  columns: Column[];
  rows: Array<Record<string, Cell>>;
};

export type Snapshot = { size: number; at: string; tables: TableDump[] };

const LIMIT = 1000;

function quote(name: string) {
  return `"${name.replaceAll('"', '""')}"`;
}

function cell(value: unknown): Cell {
  if (value === null || value === undefined) return null;
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Uint8Array) return `<blob ${value.byteLength} bytes>`;
  if (typeof value === "number" || typeof value === "string") return value;
  return String(value);
}

function dump(name: string): TableDump {
  const t = quote(name);
  const columns = (
    db.prepare(`PRAGMA table_info(${t})`).all() as Array<{ name: string; type: string; pk: number; notnull: number }>
  ).map((c) => ({ name: c.name, type: c.type, pk: c.pk > 0, notnull: c.notnull === 1 }));
  const { count } = db.prepare(`SELECT COUNT(*) AS count FROM ${t}`).get() as { count: number };
  const rows = (db.prepare(`SELECT * FROM ${t} LIMIT ${LIMIT}`).all() as Array<Record<string, unknown>>).map((row) =>
    Object.fromEntries(columns.map((c) => [c.name, cell(row[c.name])])),
  );
  return { name, count: Number(count), columns, rows };
}

export function snapshot(): Snapshot {
  const names = (
    db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all() as Array<{ name: string }>
  ).map((r) => r.name);
  const { size } = db
    .prepare("SELECT page_count * page_size AS size FROM pragma_page_count(), pragma_page_size()")
    .get() as { size: number };
  return { size: Number(size), at: new Date().toISOString(), tables: names.map(dump) };
}

export const ROW_LIMIT = LIMIT;

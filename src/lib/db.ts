import "server-only";

import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const path = resolve(/*turbopackIgnore: true*/ process.env.DATABASE_PATH ?? "data/i.db");

const globalForDb = globalThis as unknown as { db?: DatabaseSync };

function open() {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS focus_sessions (
      id              TEXT PRIMARY KEY,
      start           TEXT NOT NULL,
      end             TEXT NOT NULL,
      planned_minutes INTEGER NOT NULL,
      completed       INTEGER NOT NULL,
      received_at     TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS focus_sessions_start ON focus_sessions (start);
  `);
  return db;
}

// One connection per process; survives dev hot reloads.
export const db = (globalForDb.db ??= open());

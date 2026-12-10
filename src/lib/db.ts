import "server-only";

import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const path = process.env.DATABASE_PATH ?? join(process.cwd(), "data", "i.db");

const globalForDb = globalThis as unknown as { db?: DatabaseSync };

function open() {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL");
  return db;
}

function hasColumn(db: DatabaseSync, table: string, column: string) {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).some((c) => c.name === column);
}

function migrate(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS focus_sessions (
      id              TEXT PRIMARY KEY,
      start           TEXT NOT NULL,
      end             TEXT NOT NULL,
      planned_minutes INTEGER NOT NULL,
      completed       INTEGER NOT NULL,
      received_at     TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS focus_sessions_start ON focus_sessions (start);
    CREATE TABLE IF NOT EXISTS todos (
      id         TEXT PRIMARY KEY,
      text       TEXT NOT NULL,
      created_at TEXT NOT NULL,
      done_at    TEXT
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS scroll_sessions (
      id          TEXT PRIMARY KEY,
      site        TEXT NOT NULL,
      start       TEXT NOT NULL,
      end         TEXT NOT NULL,
      running     INTEGER NOT NULL DEFAULT 0,
      received_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS scroll_sessions_start ON scroll_sessions (start);
    CREATE TABLE IF NOT EXISTS reminders (
      id         TEXT PRIMARY KEY,
      text       TEXT NOT NULL,
      due_day    TEXT NOT NULL,
      due_time   TEXT,
      created_at TEXT NOT NULL,
      done_at    TEXT
    );
    CREATE INDEX IF NOT EXISTS reminders_due ON reminders (due_day, due_time);
  `);
  if (!hasColumn(db, "focus_sessions", "running")) {
    db.exec("ALTER TABLE focus_sessions ADD COLUMN running INTEGER NOT NULL DEFAULT 0");
  }
  if (!hasColumn(db, "reminders", "repeat")) {
    db.exec("ALTER TABLE reminders ADD COLUMN repeat TEXT");
  }
  if (!hasColumn(db, "todos", "priority")) {
    db.exec("ALTER TABLE todos ADD COLUMN priority INTEGER NOT NULL DEFAULT 0");
  }
  if (!hasColumn(db, "todos", "due_day")) {
    db.exec("ALTER TABLE todos ADD COLUMN due_day TEXT");
  }
  if (!hasColumn(db, "reminders", "priority")) {
    db.exec("ALTER TABLE reminders ADD COLUMN priority INTEGER NOT NULL DEFAULT 0");
  }
  if (!hasColumn(db, "reminders", "next_id")) {
    db.exec("ALTER TABLE reminders ADD COLUMN next_id TEXT");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS commands (
      id         TEXT PRIMARY KEY,
      kind       TEXT NOT NULL,
      minutes    INTEGER,
      created_at TEXT NOT NULL,
      taken_at   TEXT
    );
  `);
}

export const db = (globalForDb.db ??= open());

migrate(db);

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
  `);
  if (!hasColumn(db, "focus_sessions", "running")) {
    db.exec("ALTER TABLE focus_sessions ADD COLUMN running INTEGER NOT NULL DEFAULT 0");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id         TEXT PRIMARY KEY,
      text       TEXT NOT NULL,
      due_day    TEXT,
      due_time   TEXT,
      repeat     TEXT,
      priority   INTEGER NOT NULL DEFAULT 0,
      next_id    TEXT,
      created_at TEXT NOT NULL,
      done_at    TEXT
    );
    CREATE INDEX IF NOT EXISTS tasks_due ON tasks (due_day, due_time);
    CREATE TABLE IF NOT EXISTS notes (
      id         TEXT PRIMARY KEY,
      body       TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS notes_updated ON notes (updated_at);
  `);
  if (!hasColumn(db, "notes", "color")) db.exec("ALTER TABLE notes ADD COLUMN color TEXT");
  if (!hasColumn(db, "tasks", "project")) db.exec("ALTER TABLE tasks ADD COLUMN project TEXT");
  if (!hasColumn(db, "tasks", "position")) db.exec("ALTER TABLE tasks ADD COLUMN position REAL");
  if (!hasColumn(db, "notes", "position")) {
    db.exec("ALTER TABLE notes ADD COLUMN position REAL");
    db.exec("UPDATE notes SET position = (SELECT COUNT(*) FROM notes AS newer WHERE newer.updated_at > notes.updated_at)");
  }
  db.exec("DROP TABLE IF EXISTS todos; DROP TABLE IF EXISTS reminders;");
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

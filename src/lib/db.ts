import "server-only";

import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const DATABASE_PATH = process.env.DATABASE_PATH ?? join(process.cwd(), "data", "i.db");

const path = DATABASE_PATH;

const globalForDb = globalThis as unknown as { db?: DatabaseSync };

function open() {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA busy_timeout = 5000");
  return db;
}

function hasColumn(db: DatabaseSync, table: string, column: string) {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).some((c) => c.name === column);
}

function addColumn(db: DatabaseSync, table: string, column: string, definition: string) {
  if (!hasColumn(db, table, column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

const MIGRATIONS: Array<(db: DatabaseSync) => void> = [
  (db) => {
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
      CREATE TABLE IF NOT EXISTS scroll_sessions (
        id          TEXT PRIMARY KEY,
        site        TEXT NOT NULL,
        start       TEXT NOT NULL,
        end         TEXT NOT NULL,
        running     INTEGER NOT NULL DEFAULT 0,
        received_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS scroll_sessions_start ON scroll_sessions (start);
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
    addColumn(db, "focus_sessions", "running", "INTEGER NOT NULL DEFAULT 0");
    addColumn(db, "notes", "color", "TEXT");
    addColumn(db, "tasks", "project", "TEXT");
    addColumn(db, "tasks", "position", "REAL");
    if (!hasColumn(db, "notes", "position")) {
      db.exec("ALTER TABLE notes ADD COLUMN position REAL");
      db.exec("UPDATE notes SET position = (SELECT COUNT(*) FROM notes AS newer WHERE newer.updated_at > notes.updated_at)");
    }
  },
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        id         TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        seen_at    TEXT NOT NULL
      );
    `);
  },
  (db) => {
    addColumn(db, "tasks", "anchor_day", "INTEGER");
  },
  (db) => {
    db.exec("DROP TABLE IF EXISTS people");
  },
  () => {},
  (db) => {
    if (hasColumn(db, "notes", "stack")) db.exec("ALTER TABLE notes DROP COLUMN stack");
  },
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS links (
        id         TEXT PRIMARY KEY,
        title      TEXT NOT NULL,
        url        TEXT NOT NULL,
        category   TEXT,
        source     TEXT NOT NULL DEFAULT 'manual',
        position   REAL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS links_source ON links (source, position);
    `);
    const seed = db.prepare(
      "INSERT INTO links (id, title, url, category, source, position, created_at) VALUES (?, ?, ?, 'Everyday', 'manual', ?, ?)",
    );
    const now = new Date().toISOString();
    [
      ["Mail", "https://mail.proton.me/"],
      ["Calendar", "https://calendar.google.com/"],
      ["GitHub", "https://github.com/nenadmarinkovic"],
      ["CER10", "https://cer10.org/"],
      ["Monolinie", "https://preview.monolinie.com/"],
      ["Ops", "https://ops.monolinie.com/"],
      ["Sprachenwald", "https://preview.sprachenwald.com/"],
      ["Maps", "https://maps.google.com/"],
      ["Hetzner", "https://console.hetzner.com/projects"],
      ["Deutsch", "https://de.nenadmarinkovic.com/"],
    ].forEach(([title, url], index) => seed.run(crypto.randomUUID(), title, url, index, now));
  },
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS favicons (
        host       TEXT PRIMARY KEY,
        type       TEXT,
        data       BLOB,
        fetched_at TEXT NOT NULL
      );
    `);
  },
];

function migrate(db: DatabaseSync) {
  const { user_version: version } = db.prepare("PRAGMA user_version").get() as { user_version: number };
  for (let next = version; next < MIGRATIONS.length; next++) {
    db.exec("BEGIN");
    try {
      MIGRATIONS[next](db);
      db.exec(`PRAGMA user_version = ${next + 1}`);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}

export const db = (globalForDb.db ??= open());

migrate(db);

export function reorderRows(table: "tasks" | "notes", ids: string[]) {
  const read = db.prepare(`SELECT position FROM ${table} WHERE id = ?`);
  const place = db.prepare(`UPDATE ${table} SET position = ? WHERE id = ?`);
  db.exec("BEGIN");
  try {
    const slots = ids
      .map((id) => (read.get(id) as { position: number | null } | undefined)?.position ?? null)
      .filter((position): position is number => position !== null)
      .sort((a, b) => a - b);
    const reuse = slots.length === ids.length && new Set(slots).size === slots.length;
    ids.forEach((id, index) => place.run(reuse ? slots[index] : index, id));
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

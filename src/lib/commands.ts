import "server-only";

import { db } from "@/lib/db";

export type Command = { id: string; kind: "start" | "stop"; minutes: number | null };

const FRESH_MS = 2 * 60 * 1000;

const waiters: Set<() => void> = ((globalThis as { __macWaiters?: Set<() => void> }).__macWaiters ??= new Set());

const insert = db.prepare("INSERT INTO commands (id, kind, minutes, created_at) VALUES (?, ?, ?, ?)");
const fresh = db.prepare("SELECT id, kind, minutes FROM commands WHERE taken_at IS NULL AND created_at >= ? ORDER BY created_at");
const take = db.prepare("UPDATE commands SET taken_at = ? WHERE taken_at IS NULL");
const prune = db.prepare("DELETE FROM commands WHERE created_at < ?");
const latest = db.prepare("SELECT kind FROM commands WHERE taken_at IS NULL AND created_at >= ? ORDER BY created_at DESC LIMIT 1");
const seen = db.prepare("INSERT INTO settings (key, value) VALUES ('mac_seen', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value");
const lastSeen = db.prepare("SELECT value FROM settings WHERE key = 'mac_seen'");

export function queueCommand(kind: Command["kind"], minutes: number | null = null) {
  insert.run(
    crypto.randomUUID(),
    kind,
    minutes,
    new Date().toISOString(),
  );
  for (const wake of [...waiters]) wake();
}

export function nextCommand(timeoutMs: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      waiters.delete(done);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    waiters.add(done);
    signal.addEventListener("abort", done);
  });
}

export function takeCommands(now: Date): Command[] {
  const since = new Date(now.getTime() - FRESH_MS).toISOString();
  db.exec("BEGIN");
  try {
    const rows = fresh.all(since) as Command[];
    take.run(now.toISOString());
    prune.run(new Date(now.getTime() - 7 * 86_400_000).toISOString());
    db.exec("COMMIT");
    return rows.map((row) => ({ id: row.id, kind: row.kind, minutes: row.minutes }));
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function pendingCommand(now: Date) {
  const since = new Date(now.getTime() - FRESH_MS).toISOString();
  return (
    (latest.get(since) as
      | { kind: Command["kind"] }
      | undefined) ?? null
  );
}

export function markMacSeen(now: Date) {
  seen.run(now.toISOString());
}

export function macSeen(): Date | null {
  const row = lastSeen.get() as { value: string } | undefined;
  return row ? new Date(row.value) : null;
}

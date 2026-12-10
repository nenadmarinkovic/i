import "server-only";

import { db } from "@/lib/db";

export type Command = { id: string; kind: "start" | "stop"; minutes: number | null };

const FRESH_MS = 2 * 60 * 1000;

export function queueCommand(kind: Command["kind"], minutes: number | null = null) {
  db.prepare("INSERT INTO commands (id, kind, minutes, created_at) VALUES (?, ?, ?, ?)").run(
    crypto.randomUUID(),
    kind,
    minutes,
    new Date().toISOString(),
  );
}

export function takeCommands(now: Date): Command[] {
  const since = new Date(now.getTime() - FRESH_MS).toISOString();
  db.exec("BEGIN");
  try {
    const rows = db
      .prepare("SELECT id, kind, minutes FROM commands WHERE taken_at IS NULL AND created_at >= ? ORDER BY created_at")
      .all(since) as Command[];
    db.prepare("UPDATE commands SET taken_at = ? WHERE taken_at IS NULL").run(now.toISOString());
    db.prepare("DELETE FROM commands WHERE created_at < ?").run(new Date(now.getTime() - 7 * 86_400_000).toISOString());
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
    (db.prepare("SELECT kind FROM commands WHERE taken_at IS NULL AND created_at >= ? ORDER BY created_at DESC LIMIT 1").get(since) as
      | { kind: Command["kind"] }
      | undefined) ?? null
  );
}

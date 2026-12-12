import "server-only";

import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";

import { DATABASE_PATH, db } from "@/lib/db";
import { backupDue, backupName, backupsToPrune, isBackupFile } from "@/lib/machine-parse";

const HOUR = 3_600_000;

const state = globalThis as unknown as { backupTimer?: NodeJS.Timeout; backupRunning?: boolean };

export function backupDir(): string {
  return resolve(/*turbopackIgnore: true*/ process.env.BACKUP_DIR || join(dirname(DATABASE_PATH), "backups"));
}

function keep(): number {
  const n = Number(process.env.BACKUP_KEEP);
  return Number.isInteger(n) && n > 0 ? n : 30;
}

async function latestBackup(dir: string): Promise<number | null> {
  try {
    const names = (await readdir(/*turbopackIgnore: true*/ dir)).filter(isBackupFile);
    const times = await Promise.all(names.map(async (name) => (await stat(/*turbopackIgnore: true*/ join(dir, name))).mtimeMs));
    return times.length ? Math.max(...times) : null;
  } catch {
    return null;
  }
}

export async function runBackup(): Promise<string> {
  if (state.backupRunning) throw new Error("A backup is already running");
  state.backupRunning = true;
  const dir = backupDir();
  const name = backupName(new Date());
  const raw = join(dir, `${name}.tmp`);
  const part = join(dir, `${name}.part`);
  try {
    await mkdir(/*turbopackIgnore: true*/ dir, { recursive: true });
    await rm(/*turbopackIgnore: true*/ raw, { force: true });
    db.exec(`VACUUM INTO '${raw.replaceAll("'", "''")}'`);

    const copy = new DatabaseSync(raw, { readOnly: true });
    const check = copy.prepare("PRAGMA integrity_check").get() as { integrity_check?: string } | undefined;
    copy.close();
    if (check?.integrity_check !== "ok") throw new Error(`Integrity check failed: ${check?.integrity_check ?? "no answer"}`);

    await pipeline(createReadStream(raw), createGzip({ level: 9 }), createWriteStream(part));
    await rename(/*turbopackIgnore: true*/ part, join(dir, name));

    const old = backupsToPrune(await readdir(/*turbopackIgnore: true*/ dir), keep());
    await Promise.all(old.map((file) => rm(/*turbopackIgnore: true*/ join(dir, file), { force: true })));
    return join(dir, name);
  } finally {
    await rm(/*turbopackIgnore: true*/ raw, { force: true }).catch(() => {});
    await rm(/*turbopackIgnore: true*/ part, { force: true }).catch(() => {});
    state.backupRunning = false;
  }
}

async function backupIfDue() {
  const dir = backupDir();
  if (!backupDue(await latestBackup(dir), Date.now())) return;
  try {
    console.log(`[backup] wrote ${await runBackup()}`);
  } catch (error) {
    console.error("[backup] failed:", error);
  }
}

export function scheduleBackups() {
  if (state.backupTimer) return;
  state.backupTimer = setInterval(backupIfDue, HOUR);
  state.backupTimer.unref();
  setTimeout(backupIfDue, 60_000).unref();
}

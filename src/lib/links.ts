import "server-only";

import type { FlatLink } from "@/lib/bookmarks";
import { db } from "@/lib/db";

export type LinkSource = "manual" | "chrome";

export type SavedLink = {
  id: string;
  title: string;
  url: string;
  category: string | null;
  source: LinkSource;
};

const list = db.prepare(
  "SELECT id, title, url, category, source FROM links ORDER BY source = 'chrome', position IS NULL, position, created_at",
);
const insert = db.prepare(
  "INSERT INTO links (id, title, url, category, source, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
);
const edit = db.prepare(
  "UPDATE links SET title = ?, url = ?, category = ? WHERE id = ? AND source = 'manual'",
);
const remove = db.prepare(
  "DELETE FROM links WHERE id = ? AND source = 'manual'",
);
const lastManual = db.prepare(
  "SELECT COALESCE(MAX(position), -1) AS position FROM links WHERE source = 'manual'",
);
const findManual = db.prepare(
  "SELECT id FROM links WHERE source = 'manual' AND url = ?",
);
const clearChrome = db.prepare("DELETE FROM links WHERE source = 'chrome'");
const readSetting = db.prepare("SELECT value FROM settings WHERE key = ?");
const writeSetting = db.prepare(
  "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
);

const SYNCED = "links.chrome_synced_at";

export function links(): SavedLink[] {
  return (list.all() as SavedLink[]).map(
    ({ id, title, url, category, source }) => ({
      id,
      title,
      url,
      category,
      source,
    }),
  );
}

export function addLink(title: string, url: string, category: string | null) {
  const existing = findManual.get(url) as { id: string } | undefined;
  if (existing) {
    edit.run(title, url, category, existing.id);
    return existing.id;
  }
  const id = crypto.randomUUID();
  const { position } = lastManual.get() as { position: number };
  insert.run(
    id,
    title,
    url,
    category,
    "manual",
    position + 1,
    new Date().toISOString(),
  );
  return id;
}

export function updateLink(
  id: string,
  title: string,
  url: string,
  category: string | null,
) {
  edit.run(title, url, category, id);
}

export function deleteLink(id: string) {
  remove.run(id);
}

export function replaceChromeLinks(found: FlatLink[]) {
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    clearChrome.run();
    found.forEach((link, index) =>
      insert.run(
        crypto.randomUUID(),
        link.title,
        link.url,
        link.category,
        "chrome",
        index,
        now,
      ),
    );
    writeSetting.run(SYNCED, now);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function chromeSyncedAt() {
  return (
    (readSetting.get(SYNCED) as { value: string } | undefined)?.value ?? null
  );
}

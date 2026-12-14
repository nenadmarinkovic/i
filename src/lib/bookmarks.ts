import "server-only";

import type { FlatBookmark } from "@/lib/bookmark-parse";
import { db } from "@/lib/db";

export type BookmarkSource = "manual" | "chrome";

export type Bookmark = {
  id: string;
  title: string;
  url: string;
  category: string | null;
  source: BookmarkSource;
};

const list = db.prepare(
  "SELECT id, title, url, category, source FROM bookmarks ORDER BY source = 'chrome', position IS NULL, position, created_at",
);
const insert = db.prepare(
  "INSERT INTO bookmarks (id, title, url, category, source, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
);
const edit = db.prepare(
  "UPDATE bookmarks SET title = ?, url = ?, category = ? WHERE id = ? AND source = 'manual'",
);
const remove = db.prepare(
  "DELETE FROM bookmarks WHERE id = ? AND source = 'manual'",
);
const lastManual = db.prepare(
  "SELECT COALESCE(MAX(position), -1) AS position FROM bookmarks WHERE source = 'manual'",
);
const findManual = db.prepare(
  "SELECT id FROM bookmarks WHERE source = 'manual' AND url = ?",
);
const clearChrome = db.prepare("DELETE FROM bookmarks WHERE source = 'chrome'");
const readSetting = db.prepare("SELECT value FROM settings WHERE key = ?");
const writeSetting = db.prepare(
  "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
);

const SYNCED = "bookmarks.chrome_synced_at";

export function bookmarks(): Bookmark[] {
  return (list.all() as Bookmark[]).map(
    ({ id, title, url, category, source }) => ({
      id,
      title,
      url,
      category,
      source,
    }),
  );
}

export function addBookmark(title: string, url: string, category: string | null) {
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

export function updateBookmark(
  id: string,
  title: string,
  url: string,
  category: string | null,
) {
  edit.run(title, url, category, id);
}

export function deleteBookmark(id: string) {
  remove.run(id);
}

export function replaceChromeBookmarks(found: FlatBookmark[]) {
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    clearChrome.run();
    found.forEach((bookmark, index) =>
      insert.run(
        crypto.randomUUID(),
        bookmark.title,
        bookmark.url,
        bookmark.category,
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

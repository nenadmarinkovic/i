export type FlatBookmark = { title: string; url: string; category: string };

type Node = { title?: unknown; url?: unknown; children?: unknown };

const MAX_BOOKMARKS = 5000;

export function cleanUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > 2048) return null;
  try {
    const url = new URL(
      /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`,
    );
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function cleanCategory(value: unknown) {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim().slice(0, 120);
  return text || null;
}

function text(value: unknown) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function children(node: Node): Node[] {
  return Array.isArray(node.children) ? (node.children as Node[]) : [];
}

export function flattenBookmarks(tree: unknown): FlatBookmark[] {
  const top = Array.isArray(tree) ? (tree as Node[]) : [];
  const roots =
    top.length === 1 && !text(top[0].title) ? children(top[0]) : top;
  const found: FlatBookmark[] = [];
  const seen = new Set<string>();

  function walk(node: Node, path: string[], root: string) {
    if (found.length >= MAX_BOOKMARKS) return;
    if (node.url !== undefined) {
      const url = cleanUrl(node.url);
      if (!url || seen.has(url)) return;
      seen.add(url);
      found.push({
        title: (text(node.title) || hostOf(url)).slice(0, 200),
        url,
        category:
          (path.length ? path.join(" / ") : root).slice(0, 120) || "Bookmarks",
      });
      return;
    }
    const name = text(node.title);
    for (const child of children(node))
      walk(child, name ? [...path, name] : path, root);
  }

  for (const root of roots) {
    const name = text(root.title) || "Bookmarks";
    for (const child of children(root)) walk(child, [], name);
  }
  return found;
}

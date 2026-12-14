import { readJson, rejectUnauthorized } from "@/lib/api-auth";
import { flattenBookmarks } from "@/lib/bookmarks";
import { chromeSyncedAt, links, replaceChromeLinks } from "@/lib/links";

export async function GET(request: Request) {
  const rejected = rejectUnauthorized(request, "LINKS_TOKEN");
  if (rejected) return rejected;
  return Response.json({
    count: links().filter((link) => link.source === "chrome").length,
    syncedAt: chromeSyncedAt(),
  });
}

export async function PUT(request: Request) {
  const rejected = rejectUnauthorized(request, "LINKS_TOKEN");
  if (rejected) return rejected;
  if (Number(request.headers.get("content-length") ?? 0) > 8_000_000) {
    return Response.json({ error: "too large" }, { status: 413 });
  }
  const json = await readJson(request);
  if (json instanceof Response) return json;
  const { tree } = (json.body ?? {}) as { tree?: unknown };
  if (!Array.isArray(tree))
    return Response.json({ error: "tree is required" }, { status: 400 });
  const found = flattenBookmarks(tree);
  replaceChromeLinks(found);
  return Response.json({ count: found.length, syncedAt: chromeSyncedAt() });
}

import { reject } from "@/lib/cli-api";
import { chromeSyncedAt, bookmarks } from "@/lib/bookmarks";

export async function GET(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  return Response.json({ bookmarks: bookmarks(), syncedAt: chromeSyncedAt() });
}

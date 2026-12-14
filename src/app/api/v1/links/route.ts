import { reject } from "@/lib/cli-api";
import { chromeSyncedAt, links } from "@/lib/links";

export async function GET(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  return Response.json({ links: links(), syncedAt: chromeSyncedAt() });
}

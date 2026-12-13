import { requireAuth } from "@/lib/auth-server";
import { favicon, isAllowedHost } from "@/lib/favicons";

export async function GET(request: Request) {
  try {
    await requireAuth();
  } catch {
    return new Response(null, { status: 401 });
  }
  const host = (
    new URL(request.url).searchParams.get("host") ?? ""
  ).toLowerCase();
  if (!isAllowedHost(host)) return new Response(null, { status: 404 });
  const found = await favicon(host);
  if (!found) {
    return new Response(null, {
      status: 404,
      headers: { "cache-control": "private, max-age=86400" },
    });
  }
  return new Response(Buffer.from(found.data), {
    headers: {
      "content-type": found.type,
      "cache-control": "private, max-age=604800",
      "content-security-policy":
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "x-content-type-options": "nosniff",
    },
  });
}

import { getAuthedFromCookie } from "@/lib/auth-server";
import { attachment } from "@/lib/mail";

export async function GET(request: Request) {
  if (!(await getAuthedFromCookie())) return new Response("Unauthorized", { status: 401 });
  const url = new URL(request.url);
  const folder = url.searchParams.get("folder") ?? "";
  const uid = Number(url.searchParams.get("uid"));
  const index = Number(url.searchParams.get("index"));
  if (!folder || !Number.isInteger(uid) || uid <= 0 || !Number.isInteger(index) || index < 0)
    return new Response("Bad request", { status: 400 });

  try {
    const file = await attachment(folder, uid, index);
    const name = file.filename.replace(/[\r\n"]/g, "_");
    return new Response(new Uint8Array(file.content), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

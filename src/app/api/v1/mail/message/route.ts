import { fail, reject } from "@/lib/cli-api";
import { mailConfig, openMessage } from "@/lib/mail";

export async function GET(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  if (!mailConfig()) return fail("mail isn't set up on the server", 503);
  const params = new URL(request.url).searchParams;
  const folder = params.get("folder")?.slice(0, 200) || "INBOX";
  const uid = Number(params.get("uid"));
  if (!Number.isInteger(uid) || uid <= 0) return fail("uid must be a positive number");
  try {
    return Response.json({ message: await openMessage(folder, uid) });
  } catch (error) {
    console.error("Mail message failed:", error instanceof Error ? error.message : error);
    return fail("couldn't open that message", 502);
  }
}

import { fail, reject } from "@/lib/cli-api";
import { mailbox, mailConfig } from "@/lib/mail";

export async function GET(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  const config = mailConfig();
  if (!config) return fail("mail isn't set up on the server", 503);
  const params = new URL(request.url).searchParams;
  const folder = params.get("folder")?.slice(0, 200) || "INBOX";
  const query = params.get("q")?.slice(0, 200) ?? "";
  try {
    const { folders, listing } = await mailbox(folder, query);
    return Response.json({ address: config.user, folders, listing });
  } catch (error) {
    console.error("Mail failed:", error instanceof Error ? error.message : error);
    return fail("can't reach the mail server right now", 502);
  }
}

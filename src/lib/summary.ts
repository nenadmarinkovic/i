const SUMMARY = /<summary>([\s\S]*?)<\/summary>/g;

export function summaryOf(reply: string): string | null {
  const found = [...reply.matchAll(SUMMARY)].at(-1)?.[1].replace(/\s+/g, " ").trim();
  if (!found || found.split(" ").length > 30) return null;
  return found;
}

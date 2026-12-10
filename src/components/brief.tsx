import { connection } from "next/server";

import { brief, partOfDay } from "@/lib/brief";
import { localDay } from "@/lib/dates";

export async function Brief() {
  await connection();
  const now = new Date();
  const text = await brief(localDay(now), partOfDay(now));
  if (!text) return null;
  return <p className="max-w-2xl text-[0.9375rem] leading-relaxed text-pretty text-muted-foreground">{text}</p>;
}

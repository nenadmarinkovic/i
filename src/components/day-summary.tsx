import { connection } from "next/server";
import { Suspense } from "react";

import { brief, partOfDay } from "@/lib/brief";
import { localDay } from "@/lib/dates";
import { day, plainSummary } from "@/lib/day";

const TEXT = "font-display text-[1.375rem] leading-[1.4] tracking-tight text-pretty";

async function Written({ fallback }: { fallback: string }) {
  const now = new Date();
  const text = await brief(localDay(now), partOfDay(now));
  return <p className={TEXT}>{text ?? fallback}</p>;
}

export async function DaySummary() {
  await connection();
  const plain = plainSummary(day(new Date()));
  return (
    <Suspense fallback={<p className={`${TEXT} text-muted-foreground`}>{plain}</p>}>
      <Written fallback={plain} />
    </Suspense>
  );
}

export function SummarySkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-label="Loading summary">
      <div className="skeleton h-6 w-full rounded-lg" />
      <div className="skeleton h-6 w-11/12 rounded-lg" />
      <div className="skeleton h-6 w-2/3 rounded-lg" />
    </div>
  );
}

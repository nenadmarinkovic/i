import { SparklesIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";

import { hasAI } from "@/lib/ai";
import { brief, partOfDay } from "@/lib/brief";
import { localDay } from "@/lib/dates";
import { day, plainSummary, type Day } from "@/lib/day";
import { cn } from "@/lib/utils";

const TEXT =
  "font-display text-[1.375rem] leading-[1.4] tracking-tight text-pretty";

function Frame({
  children,
  footer,
}: {
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col gap-5">
      {children}
      <div className="mt-auto flex h-5 items-center gap-4 text-sm text-muted-foreground">
        {footer}
      </div>
    </div>
  );
}

function Hint({ children, lit }: { children: ReactNode; lit?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <HugeiconsIcon
        icon={SparklesIcon}
        size={15}
        strokeWidth={1.75}
        aria-hidden
        className={lit ? "text-signal" : "text-faint"}
      />
      {children}
    </span>
  );
}

function Plain({ day }: { day: Day }) {
  return (
    <Frame
      footer={
        <Hint>
          {hasAI()
            ? "Writing a summary…"
            : "Add an Anthropic key for a written summary"}
        </Hint>
      }
    >
      <p className={cn(TEXT, "text-muted-foreground")}>{plainSummary(day)}</p>
    </Frame>
  );
}

async function Written({ plain }: { plain: Day }) {
  const now = new Date();
  const text = await brief(localDay(now), partOfDay(now));
  if (!text) return <Plain day={plain} />;
  return (
    <Frame
      footer={
        <Hint lit>Written by AI from your tasks, focus and scroll time</Hint>
      }
    >
      <p className={TEXT}>{text}</p>
    </Frame>
  );
}

export async function DaySummary() {
  await connection();
  const plain = day(new Date());
  return (
    <Suspense fallback={<Plain day={plain} />}>
      <Written plain={plain} />
    </Suspense>
  );
}

export function SummarySkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-label="Loading summary">
      <div className="skeleton h-6 w-full rounded-lg" />
      <div className="skeleton h-6 w-11/12 rounded-lg" />
      <div className="skeleton h-6 w-2/3 rounded-lg" />
    </div>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";

import { FocusBoard } from "@/components/focus-board";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Focus" };

export default function FocusPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-14 sm:gap-16">
          <Skeleton className="h-44" />
          <Skeleton className="h-80" />
        </div>
      }
    >
      <FocusBoard />
    </Suspense>
  );
}

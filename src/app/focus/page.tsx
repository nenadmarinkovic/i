import type { Metadata } from "next";
import { Suspense } from "react";

import { FocusBoard } from "@/components/focus-board";
import { FocusSkeleton } from "@/components/skeletons";

export const metadata: Metadata = { title: "Focus" };

export default function FocusPage() {
  return (
    <Suspense fallback={<FocusSkeleton />}>
      <FocusBoard />
    </Suspense>
  );
}

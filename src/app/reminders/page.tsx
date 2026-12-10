import type { Metadata } from "next";
import { Suspense } from "react";

import { Reminders } from "@/components/reminders";
import { Lines } from "@/components/section";

export const metadata: Metadata = { title: "Reminders" };

export default function RemindersPage() {
  return (
    <Suspense fallback={<Lines widths={["w-1/4", "w-full", "w-2/3", "w-1/2"]} />}>
      <Reminders />
    </Suspense>
  );
}

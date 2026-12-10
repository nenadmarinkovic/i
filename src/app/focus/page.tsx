import type { Metadata } from "next";

import { Focus } from "@/components/focus";
import { Scroll } from "@/components/scroll";
import { ChartSkeleton, Section } from "@/components/section";

export const metadata: Metadata = { title: "Focus" };

export default function FocusPage() {
  return (
    <>
      <Section title="Focus" fallback={<ChartSkeleton />}>
        <Focus />
      </Section>
      <Section title="Scroll" fallback={<ChartSkeleton />}>
        <Scroll />
      </Section>
    </>
  );
}

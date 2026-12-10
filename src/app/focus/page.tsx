import type { Metadata } from "next";

import { Focus } from "@/components/focus";
import { Scroll } from "@/components/scroll";
import { ChartSkeleton, Page, Section } from "@/components/section";

export const metadata: Metadata = { title: "Focus" };

export default function FocusPage() {
  return (
    <Page>
      <Section title="Focus" fallback={<ChartSkeleton />}>
        <Focus />
      </Section>
      <Section title="Scroll" fallback={<ChartSkeleton />}>
        <Scroll />
      </Section>
    </Page>
  );
}

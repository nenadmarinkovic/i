import type { Metadata } from "next";

import { People } from "@/components/people";
import { Lines, Section } from "@/components/section";

export const metadata: Metadata = { title: "People" };

export default function PeoplePage() {
  return (
    <Section title="People" fallback={<Lines widths={["w-3/4", "w-1/2"]} />}>
      <People />
    </Section>
  );
}

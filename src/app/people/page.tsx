import type { Metadata } from "next";

import { People } from "@/components/people";
import { Lines, Page, Section } from "@/components/section";

export const metadata: Metadata = { title: "People" };

export default function PeoplePage() {
  return (
    <Page>
      <Section title="People" hideTitle fallback={<Lines widths={["w-3/4", "w-1/2"]} />}>
        <People />
      </Section>
    </Page>
  );
}

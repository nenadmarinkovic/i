import type { Metadata } from "next";

import { Reminders } from "@/components/reminders";
import { Lines, Section } from "@/components/section";

export const metadata: Metadata = { title: "Reminders" };

export default function RemindersPage() {
  return (
    <Section title="Reminders" fallback={<Lines widths={["w-full", "w-2/3", "w-1/2"]} />}>
      <Reminders />
    </Section>
  );
}

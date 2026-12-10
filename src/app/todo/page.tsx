import type { Metadata } from "next";

import { Todo } from "@/components/todo";
import { Lines, Page, Section } from "@/components/section";

export const metadata: Metadata = { title: "Todo" };

export default function TodoPage() {
  return (
    <Page>
      <Section title="Todo" hideTitle fallback={<Lines widths={["w-full", "w-2/3", "w-1/2"]} />}>
        <Todo />
      </Section>
    </Page>
  );
}

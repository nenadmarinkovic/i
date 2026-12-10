import { Suspense } from "react";

import { Focus } from "@/components/focus";
import { People } from "@/components/people";
import { Scroll } from "@/components/scroll";
import { ChartSkeleton, Lines, Page, Section } from "@/components/section";
import { Today } from "@/components/today";
import { Todo } from "@/components/todo";

export default function Home() {
  return (
    <Page wide>
      <div className="pt-2 pb-6 sm:pb-8">
        <Suspense fallback={<Lines widths={["w-24", "w-64", "w-48"]} />}>
          <Today />
        </Suspense>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Focus" href="/focus" fallback={<ChartSkeleton />}>
          <Focus />
        </Section>
        <Section title="Scroll" href="/focus" fallback={<ChartSkeleton />}>
          <Scroll />
        </Section>
        <Section title="Todo" href="/todo" fallback={<Lines widths={["w-full", "w-2/3", "w-1/2"]} />}>
          <Todo />
        </Section>
        <Section title="People" href="/people" fallback={<Lines widths={["w-3/4", "w-1/2"]} />}>
          <People />
        </Section>
      </div>
    </Page>
  );
}

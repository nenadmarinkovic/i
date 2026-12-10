import { Focus } from "@/components/focus";
import { People } from "@/components/people";
import { Scroll } from "@/components/scroll";
import { ChartSkeleton, Lines, Section } from "@/components/section";
import { Todo } from "@/components/todo";

export default function Home() {
  return (
    <>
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
    </>
  );
}

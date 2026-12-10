import { Focus } from "@/components/focus";
import { Reminders } from "@/components/reminders";
import { Scroll } from "@/components/scroll";
import { ChartSkeleton, Lines, Section } from "@/components/section";
import { Todo } from "@/components/todo";

export default function Home() {
  return (
    <>
      <Section title="Focus" href="/focus" fallback={<ChartSkeleton />}>
        <Focus />
      </Section>
      <Section title="Todo" href="/todo" fallback={<Lines widths={["w-full", "w-2/3", "w-1/2"]} />}>
        <Todo />
      </Section>
      <Section title="Reminders" href="/reminders" fallback={<Lines widths={["w-full", "w-2/3"]} />}>
        <Reminders />
      </Section>
      <Section title="Scroll" href="/focus" fallback={<ChartSkeleton />}>
        <Scroll />
      </Section>
    </>
  );
}

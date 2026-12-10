import { Suspense, type ReactNode } from "react";

import { AutoRefresh } from "@/components/auto-refresh";
import { Focus } from "@/components/focus";
import { People } from "@/components/people";
import { Scroll } from "@/components/scroll";
import { Today } from "@/components/today";
import { Todo } from "@/components/todo";
import { Skeleton } from "@/components/ui/skeleton";

function Section({ title, fallback, children }: { title: string; fallback: ReactNode; children: ReactNode }) {
  const id = `section-${title.toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-5">
      <h2 id={id} className="text-sm leading-none font-normal text-muted-foreground">
        {title}
      </h2>
      <Suspense fallback={fallback}>{children}</Suspense>
    </section>
  );
}

function Lines({ widths }: { widths: string[] }) {
  return (
    <div aria-hidden className="flex flex-col gap-3">
      {widths.map((width) => (
        <Skeleton key={width} className={`h-5 ${width}`} />
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <div className="w-full pt-10 pb-32 lg:grid lg:gap-x-16 lg:pb-40 lg:max-[1399px]:grid-cols-[22rem_minmax(0,1fr)] min-[1400px]:grid-cols-[minmax(26rem,1fr)_46rem_minmax(0,1fr)] min-[1400px]:gap-x-24">
      <AutoRefresh />
      <header className="lg:sticky lg:top-24 lg:self-start">
        <Suspense fallback={<Lines widths={["w-4/5", "w-3/5", "w-2/5"]} />}>
          <Today />
        </Suspense>
      </header>

      <div className="mt-14 flex w-full max-w-184 flex-col gap-16 sm:mt-20 lg:mt-1.5">
        <Section title="Focus" fallback={<Skeleton className="h-36 w-full" />}>
          <Focus />
        </Section>
        <Section title="Scroll" fallback={<Skeleton className="h-36 w-full" />}>
          <Scroll />
        </Section>
        <Section title="Todo" fallback={<Lines widths={["w-full", "w-2/3", "w-1/2"]} />}>
          <Todo />
        </Section>
        <Section title="People" fallback={<Lines widths={["w-3/4", "w-1/2"]} />}>
          <People />
        </Section>
      </div>
    </div>
  );
}

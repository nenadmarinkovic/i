import { Suspense } from "react";

import { Agenda } from "@/components/agenda";
import { Glance } from "@/components/glance";
import { Lines, Section } from "@/components/section";
import { Skeleton } from "@/components/ui/skeleton";

export default function Home() {
  return (
    <>
      <Section
        title="At a glance"
        fallback={
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="col-span-2 h-36 rounded-2xl sm:col-span-1" />
          </div>
        }
      >
        <Glance />
      </Section>
      <Suspense fallback={<Lines widths={["w-full", "w-2/3", "w-1/2", "w-3/5"]} />}>
        <Agenda />
      </Suspense>
    </>
  );
}

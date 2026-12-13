import { Suspense } from "react";

import { Attention } from "@/components/attention";
import { CheerSlot } from "@/components/cheer";
import { Dashboard } from "@/components/dashboard";
import { DaySummary, SummarySkeleton } from "@/components/day-summary";
import { DepartureSkeleton, StatementSkeleton, TodaySkeleton } from "@/components/skeletons";
import { Today } from "@/components/today";
import { Transit } from "@/components/transit";

export default function Home() {
  return (
    <Suspense fallback={<TodaySkeleton />}>
      <Dashboard
        hero={
          <>
            <Suspense fallback={<StatementSkeleton />}>
              <Today
                name="Nenad"
                clock={false}
                summary={
                  <CheerSlot>
                    <Suspense fallback={<SummarySkeleton />}>
                      <DaySummary />
                    </Suspense>
                  </CheerSlot>
                }
              />
            </Suspense>
            <Suspense fallback={null}>
              <Attention />
            </Suspense>
          </>
        }
        transit={
          <Suspense fallback={<DepartureSkeleton />}>
            <Transit />
          </Suspense>
        }
      />
    </Suspense>
  );
}

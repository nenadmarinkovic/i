import { Suspense } from "react";

import { DaySummary, SummarySkeleton } from "@/components/day-summary";
import { Dashboard } from "@/components/dashboard";
import { QuickLinks } from "@/components/quick-links";
import { DepartureSkeleton, TodaySkeleton } from "@/components/skeletons";
import { Today } from "@/components/today";
import { Transit } from "@/components/transit";

export default function Home() {
  return (
    <Suspense fallback={<TodaySkeleton />}>
      <Dashboard
        statement={
          <Today
            name="Nenad"
            summary={
              <Suspense fallback={<SummarySkeleton />}>
                <DaySummary />
              </Suspense>
            }
          />
        }
        transit={
          <Suspense fallback={<DepartureSkeleton />}>
            <Transit />
          </Suspense>
        }
        links={<QuickLinks />}
      />
    </Suspense>
  );
}

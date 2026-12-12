import { Suspense } from "react";

import { Dashboard } from "@/components/dashboard";
import { QuickLinks } from "@/components/quick-links";
import { OpsLine } from "@/components/ops-line";
import { DepartureSkeleton, TodaySkeleton } from "@/components/skeletons";
import { Transit } from "@/components/transit";

export default function Home() {
  return (
    <>
      <Suspense fallback={null}>
        <OpsLine />
      </Suspense>
      <Suspense fallback={<TodaySkeleton />}>
        <Dashboard
          transit={
            <Suspense fallback={<DepartureSkeleton />}>
              <Transit />
            </Suspense>
          }
          links={<QuickLinks />}
        />
      </Suspense>
    </>
  );
}

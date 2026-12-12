import { Suspense } from "react";

import { Dashboard } from "@/components/dashboard";
import { MailLine } from "@/components/mail-line";
import { QuickLinks } from "@/components/quick-links";
import { OpsLine } from "@/components/ops-line";
import { DepartureSkeleton, TodaySkeleton } from "@/components/skeletons";
import { Transit } from "@/components/transit";

export default function Home() {
  return (
    <>
      <div className="-mb-4 flex flex-col gap-1.5 empty:hidden sm:-mb-6">
        <Suspense fallback={null}>
          <OpsLine />
        </Suspense>
        <Suspense fallback={null}>
          <MailLine />
        </Suspense>
      </div>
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

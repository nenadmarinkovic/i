import { Suspense } from "react";

import { Brief } from "@/components/brief";
import { Dashboard } from "@/components/dashboard";
import { QuickLinks } from "@/components/quick-links";
import { Lines } from "@/components/section";
import { Today } from "@/components/today";
import { Transit } from "@/components/transit";
import { Skeleton } from "@/components/ui/skeleton";

function Fallback() {
  return (
    <div className="flex flex-col gap-14 sm:gap-16">
      <Lines widths={["w-1/4", "w-3/5", "w-1/2"]} />
      <div className="grid gap-3 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="rounded-2xl bg-card p-6">
            <Skeleton className="h-44" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <>
      <Suspense fallback={<Fallback />}>
        <Dashboard
          statement={
            <div className="flex flex-col gap-6">
              <Today />
              <Suspense fallback={null}>
                <Brief />
              </Suspense>
            </div>
          }
        />
      </Suspense>
      <div className="grid gap-14 lg:grid-cols-2 lg:gap-16">
        <Suspense fallback={<Skeleton className="h-40" />}>
          <Transit />
        </Suspense>
        <QuickLinks />
      </div>
    </>
  );
}

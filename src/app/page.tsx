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
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-2xl bg-card p-6">
            <Skeleton className="h-52" />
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
      <Suspense fallback={<Skeleton className="h-36" />}>
        <Transit />
      </Suspense>
      <QuickLinks />
    </>
  );
}

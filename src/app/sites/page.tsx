import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { SitesBoard } from "@/components/sites-board";
import { SitesSkeleton } from "@/components/skeletons";

export const metadata: Metadata = { title: "Sites" };

async function Sites() {
  await connection();
  return <SitesBoard />;
}

export default function SitesPage() {
  return (
    <Suspense fallback={<SitesSkeleton />}>
      <Sites />
    </Suspense>
  );
}

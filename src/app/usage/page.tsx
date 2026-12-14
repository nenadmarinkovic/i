import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { ServerSkeleton } from "@/components/skeletons";
import { UsageBoard } from "@/components/usage-board";

export const metadata: Metadata = { title: "Usage" };

async function Usage() {
  await connection();
  return <UsageBoard />;
}

export default function UsagePage() {
  return (
    <Suspense fallback={<ServerSkeleton label="Loading usage" />}>
      <Usage />
    </Suspense>
  );
}

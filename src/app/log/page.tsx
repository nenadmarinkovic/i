import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { DokployLog } from "@/components/dokploy-log";
import { ListSkeleton } from "@/components/skeletons";

export const metadata: Metadata = { title: "Log" };

async function Log() {
  await connection();
  return <DokployLog />;
}

export default function LogPage() {
  return (
    <Suspense fallback={<ListSkeleton label="Loading Dokploy" />}>
      <Log />
    </Suspense>
  );
}

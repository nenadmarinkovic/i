import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { DbBrowser } from "@/components/db-browser";
import { ListSkeleton } from "@/components/skeletons";
import { ROW_LIMIT, snapshot } from "@/lib/inspect";

export const metadata: Metadata = { title: "Database" };

async function Db() {
  await connection();
  return <DbBrowser snapshot={snapshot()} limit={ROW_LIMIT} />;
}

export default function DbPage() {
  return (
    <Suspense fallback={<ListSkeleton label="Loading database" />}>
      <Db />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { ServerBoard } from "@/components/server-board";
import { ServerSkeleton } from "@/components/skeletons";

export const metadata: Metadata = { title: "Server" };

async function Server() {
  await connection();
  return <ServerBoard />;
}

export default function ServerPage() {
  return (
    <Suspense fallback={<ServerSkeleton />}>
      <Server />
    </Suspense>
  );
}

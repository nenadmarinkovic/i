import type { Metadata } from "next";
import { Suspense } from "react";

import { ListSkeleton } from "@/components/skeletons";
import type { View } from "@/components/task-list";
import { Tasks } from "@/components/tasks";

export const metadata: Metadata = { title: "Tasks" };

export default function TasksPage({ searchParams }: PageProps<"/tasks">) {
  const by = searchParams.then((params): View => (params.by === "date" ? "date" : "project"));
  return (
    <Suspense fallback={<ListSkeleton card label="Loading tasks" />}>
      <Tasks by={by} />
    </Suspense>
  );
}

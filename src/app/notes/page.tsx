import type { Metadata } from "next";
import { Suspense } from "react";

import { Notes } from "@/components/notes";
import { ListSkeleton } from "@/components/skeletons";

export const metadata: Metadata = { title: "Notes" };

export default function NotesPage({ searchParams }: PageProps<"/notes">) {
  return (
    <Suspense fallback={<ListSkeleton label="Loading notes" />}>
      <Notes searchParams={searchParams} />
    </Suspense>
  );
}

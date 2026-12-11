import type { Metadata } from "next";
import { Suspense } from "react";

import { Notes } from "@/components/notes";
import { NotesSkeleton } from "@/components/skeletons";

export const metadata: Metadata = { title: "Notes" };

export default function NotesPage({ searchParams }: PageProps<"/notes">) {
  return (
    <Suspense fallback={<NotesSkeleton />}>
      <Notes searchParams={searchParams} />
    </Suspense>
  );
}

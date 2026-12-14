import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { BookmarksBoard } from "@/components/bookmarks-board";
import { ListSkeleton } from "@/components/skeletons";
import { cleanUrl } from "@/lib/bookmark-parse";
import { chromeSyncedAt, bookmarks } from "@/lib/bookmarks";

export const metadata: Metadata = { title: "Bookmarks" };

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function Bookmarks({
  searchParams,
}: {
  searchParams: PageProps<"/bookmarks">["searchParams"];
}) {
  await connection();
  const params = await searchParams;
  const url = cleanUrl(first(params.url));
  const title = (first(params.title) ?? "").slice(0, 200);
  return (
    <BookmarksBoard
      bookmarks={bookmarks()}
      syncedAt={chromeSyncedAt()}
      prefill={url ? { url, title } : null}
    />
  );
}

export default function BookmarksPage({ searchParams }: PageProps<"/bookmarks">) {
  return (
    <Suspense fallback={<ListSkeleton label="Loading bookmarks" />}>
      <Bookmarks searchParams={searchParams} />
    </Suspense>
  );
}

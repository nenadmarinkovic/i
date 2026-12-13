import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { LinksBoard } from "@/components/links-board";
import { ListSkeleton } from "@/components/skeletons";
import { cleanUrl } from "@/lib/bookmarks";
import { chromeSyncedAt, links } from "@/lib/links";

export const metadata: Metadata = { title: "Links" };

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function Links({
  searchParams,
}: {
  searchParams: PageProps<"/links">["searchParams"];
}) {
  await connection();
  const params = await searchParams;
  const url = cleanUrl(first(params.url));
  const title = (first(params.title) ?? "").slice(0, 200);
  return (
    <LinksBoard
      links={links()}
      syncedAt={chromeSyncedAt()}
      prefill={url ? { url, title } : null}
    />
  );
}

export default function LinksPage({ searchParams }: PageProps<"/links">) {
  return (
    <Suspense fallback={<ListSkeleton label="Loading links" />}>
      <Links searchParams={searchParams} />
    </Suspense>
  );
}

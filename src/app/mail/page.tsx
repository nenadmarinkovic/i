import type { Metadata } from "next";
import { after, connection } from "next/server";
import { Suspense } from "react";

import { MailBrowser } from "@/components/mail-browser";
import { MailSkeleton } from "@/components/skeletons";
import { mailbox, mailConfig, warmFolders } from "@/lib/mail";

export const metadata: Metadata = { title: "Mail" };

type Params = Promise<{ folder?: string | string[]; q?: string | string[]; n?: string | string[] }>;

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

async function Mail({ searchParams }: { searchParams: Params }) {
  await connection();
  const config = mailConfig();
  if (!config) {
    return (
      <p className="text-[0.9375rem] text-muted-foreground">
        Mail isn’t set up. Add <code>MAIL_USER</code> and <code>MAIL_PASSWORD</code> to the environment.
      </p>
    );
  }
  const params = await searchParams;
  const data = await mailbox(one(params.folder) || "INBOX", one(params.q).slice(0, 200), Number(one(params.n)) || undefined).catch((error) => {
    console.error("Mail failed:", error instanceof Error ? error.message : error);
    return null;
  });
  if (!data) return <p className="text-[0.9375rem] text-muted-foreground">Can’t reach the mail server right now. Try again in a moment.</p>;
  const { folders, listing } = data;
  if (!listing.query) after(() => warmFolders(folders.filter((f) => f.path !== listing.folder.path)));
  return <MailBrowser key={`${listing.folder.path}|${listing.query}`} folders={folders} listing={listing} address={config.user} />;
}

export default function MailPage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<MailSkeleton />}>
      <Mail searchParams={searchParams} />
    </Suspense>
  );
}

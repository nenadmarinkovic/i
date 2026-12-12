import { Mail01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { connection } from "next/server";

import { inbox } from "@/lib/mail";

export async function MailLine() {
  await connection();
  const box = await inbox();
  if (!box || box.unread === 0) return null;
  const latest = box.latest[0];
  const local = box.address.split("@")[0];

  return (
    <a
      href={box.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex min-w-0 items-center gap-x-2.5 rounded-md text-[0.9375rem] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/35"
    >
      <HugeiconsIcon icon={Mail01Icon} size={17} strokeWidth={1.75} aria-hidden className="shrink-0 text-live-ink" />
      <span className="shrink-0 font-medium text-foreground">
        {box.unread} new on {local}@
      </span>
      {latest && (
        <>
          <span aria-hidden className="text-faint">
            ·
          </span>
          <span className="min-w-0 truncate text-foreground/75 hover:text-foreground">
            {latest.from}: {latest.subject}
          </span>
        </>
      )}
    </a>
  );
}

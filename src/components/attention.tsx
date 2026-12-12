import { Mail01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { connection } from "next/server";

import { inbox } from "@/lib/mail";
import { opsAlerts } from "@/lib/ops-alerts";
import { cn } from "@/lib/utils";

const PILL =
  "inline-flex h-8 items-center gap-2 rounded-full pr-3.5 pl-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/35";

export async function Attention() {
  await connection();
  const [ops, box] = await Promise.all([opsAlerts().catch(() => null), inbox().catch(() => null)]);
  const alerts = ops ? [...ops.sites, ...ops.server].sort((a, b) => (a.tone === "bad" ? 0 : 1) - (b.tone === "bad" ? 0 : 1)) : [];
  const unread = box?.unread ?? 0;
  if (alerts.length === 0 && unread === 0) return null;

  return (
    <ul aria-label="Needs attention" className="-mt-6 flex flex-wrap gap-2 sm:-mt-8">
      {box && unread > 0 && (
        <li>
          <a
            href={box.url}
            target="_blank"
            rel="noopener noreferrer"
            title={box.address}
            className={cn(PILL, "bg-live-soft text-live-ink hover:bg-live-soft/70")}
          >
            <HugeiconsIcon icon={Mail01Icon} size={15} strokeWidth={2} aria-hidden />
            {unread === 1 ? "1 new email" : `${unread} new emails`}
          </a>
        </li>
      )}
      {alerts.map((alert) => (
        <li key={`${alert.href}-${alert.text}`}>
          <Link
            href={alert.href}
            className={cn(
              PILL,
              alert.tone === "bad"
                ? "bg-alert-soft text-alert-ink hover:bg-alert-soft/70"
                : "bg-caution-soft text-caution-ink hover:bg-caution-soft/70",
            )}
          >
            <span aria-hidden className={cn("size-1.5 rounded-full", alert.tone === "bad" ? "bg-alert" : "bg-caution")} />
            {alert.text}
          </Link>
        </li>
      ))}
    </ul>
  );
}

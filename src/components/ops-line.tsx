import { Alert02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { connection } from "next/server";
import { Fragment } from "react";

import { opsAlerts } from "@/lib/ops-alerts";

export async function OpsLine() {
  await connection();
  const ops = await opsAlerts().catch(() => null);
  const alerts = ops ? [...ops.sites, ...ops.server] : [];
  if (alerts.length === 0) return null;

  return (
    <p className="-mb-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.9375rem] sm:-mb-6">
      <HugeiconsIcon
        icon={Alert02Icon}
        size={17}
        strokeWidth={1.75}
        aria-hidden
        className="shrink-0 text-signal-ink"
      />
      <span className="sr-only">Needs attention:</span>
      {alerts.map((alert, i) => (
        <Fragment key={`${alert.href}-${alert.text}`}>
          {i > 0 && (
            <span aria-hidden className="text-faint">
              ·
            </span>
          )}
          <Link
            href={alert.href}
            className="rounded-md text-foreground/75 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35"
          >
            {alert.text}
          </Link>
        </Fragment>
      ))}
    </p>
  );
}

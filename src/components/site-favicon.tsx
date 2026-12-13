"use client";

import { Globe02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Image from "next/image";
import { useState } from "react";

import { cn } from "@/lib/utils";

export function SiteFavicon({ host, className }: { host: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-2xl bg-field shadow-[inset_0_0_0_1px_var(--field-ring),var(--field-shadow)]",
        className,
      )}
    >
      {failed || !host ? (
        <HugeiconsIcon icon={Globe02Icon} size={20} strokeWidth={1.75} className="text-faint" />
      ) : (
        <Image
          src={`/api/favicon?host=${encodeURIComponent(host)}`}
          alt=""
          width={22}
          height={22}
          unoptimized
          loading="lazy"
          onError={() => setFailed(true)}
          className="size-5.5 rounded-[5px] object-contain dark:box-content dark:bg-white/90 dark:p-px"
        />
      )}
    </span>
  );
}

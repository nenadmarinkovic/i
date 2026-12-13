"use client";

import { Globe02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Image from "next/image";
import { useState, type SyntheticEvent } from "react";

import { cn } from "@/lib/utils";

function darkOnClear(img: HTMLImageElement) {
  try {
    const size = 32;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return false;
    context.drawImage(img, 0, 0, size, size);
    const { data } = context.getImageData(0, 0, size, size);
    let solid = 0;
    let light = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 40) continue;
      solid++;
      light += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
    }
    if (solid === 0) return false;
    const clear = 1 - solid / (size * size);
    return clear > 0.12 && light / solid < 0.4;
  } catch {
    return false;
  }
}

export function useFaviconTone() {
  const [backed, setBacked] = useState(false);
  const onLoad = (event: SyntheticEvent<HTMLImageElement>) => setBacked(darkOnClear(event.currentTarget));
  return { backed, onLoad };
}

export function faviconSrc(host: string) {
  return `/api/favicon?host=${encodeURIComponent(host)}`;
}

export function SiteFavicon({ host, className }: { host: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  const { backed, onLoad } = useFaviconTone();
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-2xl bg-field shadow-[inset_0_0_0_1px_var(--field-ring),var(--field-shadow)] transition-colors",
        backed && "dark:bg-white/92",
        className,
      )}
    >
      {failed || !host ? (
        <HugeiconsIcon icon={Globe02Icon} size={20} strokeWidth={1.75} className="text-faint" />
      ) : (
        <Image
          src={faviconSrc(host)}
          alt=""
          width={22}
          height={22}
          unoptimized
          loading="lazy"
          onLoad={onLoad}
          onError={() => setFailed(true)}
          className="size-5.5 rounded-[5px] object-contain"
        />
      )}
    </span>
  );
}

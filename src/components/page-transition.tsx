"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export function PageTransition({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  return (
    <div
      key={pathname}
      className={`animate-in fade-in slide-in-from-bottom-1 duration-300 ease-out motion-reduce:animate-none ${className ?? ""}`}
    >
      {children}
    </div>
  );
}

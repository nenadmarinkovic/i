"use client";

import { usePathname } from "next/navigation";
import { ViewTransition, type ReactNode } from "react";

const ENTER = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "page-in" };
const EXIT = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "page-out" };

export function PageTransition({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  return (
    <ViewTransition key={pathname} enter={ENTER} exit={EXIT} default="none">
      <div className={`page-fallback ${className ?? ""}`}>{children}</div>
    </ViewTransition>
  );
}

"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

export function Colophon() {
  const year = useSyncExternalStore(
    noSubscribe,
    () => new Date().getFullYear(),
    () => null,
  );

  return (
    <p className="text-xs text-foreground/55">
      <a
        href="https://nenadmarinkovic.com"
        target="_blank"
        rel="noopener noreferrer"
        className="text-foreground/75 transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none"
      >
        Nenad Marinković
      </a>
      {year ? ` © ${year}` : ""}
    </p>
  );
}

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
      {"Nenad’s "}
      <a
        href="https://github.com/nenadmarinkovic/i"
        target="_blank"
        rel="noopener noreferrer"
        className="transition-colors hover:text-foreground"
      >
        open-source dashboard
      </a>
      {year ? ` · © ${year}` : ""}
    </p>
  );
}

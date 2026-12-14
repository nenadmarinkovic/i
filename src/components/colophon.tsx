"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

const linkClass =
  "text-foreground/75 transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none";

export function Colophon() {
  const year = useSyncExternalStore(
    noSubscribe,
    () => new Date().getFullYear(),
    () => null,
  );

  return (
    <p className="text-xs text-foreground/55">
      <a
        href="https://github.com/nenadmarinkovic/i"
        target="_blank"
        rel="noopener noreferrer"
        className={linkClass}
      >
        Open-source project
      </a>{" "}
      by{" "}
      <a
        href="https://nenadmarinkovic.com"
        target="_blank"
        rel="noopener noreferrer"
        className={linkClass}
      >
        Nenad Marinković
      </a>
      {year ? ` · © ${year}` : ""}
    </p>
  );
}

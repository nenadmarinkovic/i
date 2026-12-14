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
      Nenad’s Dashboard
      {year ? ` · © ${year}` : ""}
    </p>
  );
}

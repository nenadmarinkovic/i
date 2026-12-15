"use client";

import { motion } from "motion/react";

export const SPRING = { type: "spring", duration: 0.5, bounce: 0.18 } as const;
export const PRESS = { type: "spring", duration: 0.25, bounce: 0.3 } as const;
export const SNAPPY = { type: "spring", duration: 0.35, bounce: 0.15 } as const;
export const MORPH = { type: "spring", duration: 0.5, bounce: 0.06 } as const;

export function TabPill({
  id,
  raised = false,
}: {
  id: string;
  raised?: boolean;
}) {
  return (
    <motion.span
      layoutId={id}
      transition={SNAPPY}
      style={{ borderRadius: 9999 }}
      className={
        raised
          ? "absolute inset-0 -z-10 bg-(--segment-on) shadow-(--segment-shadow)"
          : "absolute inset-0 -z-10 bg-tint-strong"
      }
    />
  );
}

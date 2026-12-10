"use client";

import { motion } from "motion/react";

export const SPRING = { type: "spring", duration: 0.5, bounce: 0.18 } as const;
export const PRESS = { type: "spring", duration: 0.25, bounce: 0.3 } as const;
export const SNAPPY = { type: "spring", duration: 0.35, bounce: 0.15 } as const;

export function TabPill({ id }: { id: string }) {
  return (
    <motion.span
      layoutId={id}
      transition={SNAPPY}
      style={{ borderRadius: 9999 }}
      className="absolute inset-0 -z-10 bg-muted"
    />
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";

import { Todo } from "@/components/todo";
import { Lines } from "@/components/section";

export const metadata: Metadata = { title: "Todo" };

export default function TodoPage() {
  return (
    <Suspense fallback={<Lines widths={["w-1/4", "w-full", "w-2/3", "w-1/2"]} />}>
      <Todo />
    </Suspense>
  );
}

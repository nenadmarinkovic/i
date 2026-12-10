import { Suspense } from "react";

import { FocusSummary } from "./focus-summary";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-10 px-6 py-24">
      <h1 className="text-xl font-normal">i</h1>
      <section className="flex flex-col gap-3">
        <h2 className="text-sm text-muted-foreground">Focus</h2>
        <Suspense fallback={<p className="text-muted-foreground">…</p>}>
          <FocusSummary />
        </Suspense>
      </section>
    </main>
  );
}

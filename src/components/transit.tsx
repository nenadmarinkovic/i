import { connection } from "next/server";

import { DepartureBoard } from "@/components/departure-board";
import { BlockHeading } from "@/components/section";
import { departures, STOP } from "@/lib/transit";

export async function Transit() {
  await connection();
  const items = await departures();

  return (
    <section aria-labelledby="transit-heading" className="flex flex-col gap-4">
      <BlockHeading
        id="transit-heading"
        title="Departures"
        subtitle={`From ${STOP.name}`}
      />
      {items && items.length > 0 ? (
        <DepartureBoard items={items} />
      ) : (
        <p className="rounded-2xl bg-card px-5 py-4 text-[0.9375rem] text-faint">
          {items ? "No departures right now." : "Departures are unavailable right now."}
        </p>
      )}
    </section>
  );
}

import { connection } from "next/server";

import { DepartureBoard } from "@/components/departure-board";
import { BlockHeading } from "@/components/section";
import { departures, STOP } from "@/lib/transit";

export async function Transit() {
  await connection();
  const items = await departures();

  return (
    <section aria-labelledby="transit-heading" className="flex min-w-0 flex-col gap-3">
      <BlockHeading
        id="transit-heading"
        title="Departures"
        subtitle={`From ${STOP.name}`}
      />
      {items && items.length > 0 ? (
        <DepartureBoard items={items} />
      ) : (
        <p className="py-2.5 text-[0.9375rem] text-faint">
          {items ? "No departures right now." : "Departures are unavailable right now."}
        </p>
      )}
    </section>
  );
}

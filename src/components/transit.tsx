import { TramIcon } from "@hugeicons/core-free-icons";
import { connection } from "next/server";

import { DepartureBoard } from "@/components/departure-board";
import { Card } from "@/components/section";
import { departures, STOP } from "@/lib/transit";

export async function Transit() {
  await connection();
  const items = await departures();

  return (
    <Card
      plain
      id="transit-heading"
      title="Departures"
      icon={TramIcon}
      subtitle={`From ${STOP.name}`}
      className="h-full"
    >
      {items && items.length > 0 ? (
        <DepartureBoard items={items} />
      ) : (
        <p className="text-[0.9375rem] text-faint">
          {items
            ? "No departures right now."
            : "Departures are unavailable right now."}
        </p>
      )}
    </Card>
  );
}

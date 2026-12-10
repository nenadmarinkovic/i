import "server-only";

import { cacheLife } from "next/cache";

export const STOP = {
  name: "Bruno-Marek-Allee",
  diva: "60201919",
  lines: ["O", "12"],
};

const DEPOT = /betriebs(bhf|bahnhof)/i;

export type Departures = {
  key: string;
  line: string;
  towards: string;
  times: string[];
};

type Monitor = {
  lines: Array<{
    name: string;
    towards: string;
    direction?: string;
    departures: {
      departure: Array<{
        departureTime: { timePlanned?: string; timeReal?: string };
      }>;
    };
  }>;
};

const title = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(
      /(^|[\s-])(\p{L})/gu,
      (_, gap: string, letter: string) => gap + letter.toUpperCase(),
    )
    .replace(/\bU\b$/, "")
    .trim();

export async function departures(): Promise<Departures[] | null> {
  "use cache";
  cacheLife({ stale: 15, revalidate: 20, expire: 120 });

  const url = new URL("https://www.wienerlinien.at/ogd_realtime/monitor");
  url.searchParams.set("diva", STOP.diva);

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!response.ok) return null;
    const data = await response.json();
    const monitors: Monitor[] = data?.data?.monitors ?? [];
    const runs = monitors
      .flatMap((monitor) => monitor.lines)
      .filter(
        (line) =>
          STOP.lines.includes(line.name) &&
          title(line.towards) !== STOP.name &&
          !DEPOT.test(line.towards),
      )
      .flatMap((line) =>
        line.departures.departure
          .map((d) => d.departureTime.timeReal ?? d.departureTime.timePlanned)
          .filter((time): time is string => typeof time === "string")
          .map((time) => ({
            line: line.name,
            direction: line.direction ?? line.towards,
            towards: title(line.towards),
            time: new Date(time).toISOString(),
          })),
      )
      .sort((a, b) => a.time.localeCompare(b.time));

    const groups = new Map<string, Departures>();
    for (const run of runs) {
      const key = `${run.line}-${run.direction}`;
      const group = groups.get(key) ?? {
        key,
        line: run.line,
        towards: run.towards,
        times: [],
      };
      if (group.times.length < 4) group.times.push(run.time);
      groups.set(key, group);
    }
    return [...groups.values()].sort(
      (a, b) =>
        STOP.lines.indexOf(a.line) - STOP.lines.indexOf(b.line) ||
        a.towards.localeCompare(b.towards),
    );
  } catch {
    return null;
  }
}

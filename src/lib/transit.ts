import "server-only";

import { cacheLife } from "next/cache";

export const STOP = {
  name: "Bruno-Marek-Allee",
  diva: "60201919",
  lines: ["O", "12"],
};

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
    departures: { departure: Array<{ departureTime: { timePlanned?: string; timeReal?: string } }> };
  }>;
};

const title = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/(^|[\s-])(\p{L})/gu, (_, gap: string, letter: string) => gap + letter.toUpperCase())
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
    return monitors
      .flatMap((monitor) => monitor.lines)
      .filter((line) => STOP.lines.includes(line.name) && title(line.towards) !== STOP.name)
      .map((line) => ({
        key: `${line.name}-${line.towards}`,
        line: line.name,
        towards: title(line.towards),
        times: line.departures.departure
          .map((d) => d.departureTime.timeReal ?? d.departureTime.timePlanned)
          .filter((time): time is string => typeof time === "string")
          .map((time) => new Date(time).toISOString())
          .slice(0, 4),
      }))
      .sort((a, b) => STOP.lines.indexOf(a.line) - STOP.lines.indexOf(b.line) || a.towards.localeCompare(b.towards));
  } catch {
    return null;
  }
}

import { connection } from "next/server";

import { PLACE, weather } from "@/lib/weather";

export async function Today() {
  await connection();
  const now = new Date();
  const forecast = await weather();
  const date = now.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="max-w-[26ch] font-display text-[1.625rem] leading-tight font-normal tracking-[-0.02em] text-pretty sm:max-lg:text-[2rem] sm:max-lg:leading-[1.2] min-[1400px]:text-[1.75rem]">
        {date}.{" "}
        {forecast ? (
          <>
            <span className="text-signal">{forecast.temperature}°</span> and{" "}
            {forecast.condition} in {PLACE.name}.
          </>
        ) : (
          <span className="text-muted-foreground">No weather right now.</span>
        )}
      </h1>
      {forecast && (
        <p className="text-sm text-muted-foreground tabular-nums">
          High {forecast.high}° · Low {forecast.low}° · Rain{" "}
          {forecast.rainChance}% · Sunset {forecast.sunset}
        </p>
      )}
    </div>
  );
}

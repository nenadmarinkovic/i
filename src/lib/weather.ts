import "server-only";

import { cacheLife } from "next/cache";

export const PLACE = {
  name: process.env.WEATHER_PLACE ?? "Vienna",
  latitude: Number(process.env.WEATHER_LATITUDE ?? 48.2082),
  longitude: Number(process.env.WEATHER_LONGITUDE ?? 16.3738),
};

export type Weather = {
  temperature: number;
  condition: string;
  high: number;
  low: number;
  rainChance: number;
  sunset: string;
};

const CONDITIONS: Array<[number[], string]> = [
  [[0], "clear"],
  [[1], "mostly clear"],
  [[2], "partly cloudy"],
  [[3], "overcast"],
  [[45, 48], "foggy"],
  [[51, 53, 55, 56, 57], "drizzle"],
  [[61, 63, 66, 80, 81], "rain"],
  [[65, 67, 82], "heavy rain"],
  [[71, 73, 75, 77, 85, 86], "snow"],
  [[95, 96, 99], "thunderstorms"],
];

function condition(code: number) {
  return CONDITIONS.find(([codes]) => codes.includes(code))?.[1] ?? "unsettled";
}

export async function weather(): Promise<Weather | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(PLACE.latitude),
    longitude: String(PLACE.longitude),
    current: "temperature_2m,weather_code",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunset",
    timezone: "auto",
    forecast_days: "1",
  }).toString();

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!response.ok) return null;
    const data = await response.json();
    return {
      temperature: Math.round(data.current.temperature_2m),
      condition: condition(data.current.weather_code),
      high: Math.round(data.daily.temperature_2m_max[0]),
      low: Math.round(data.daily.temperature_2m_min[0]),
      rainChance: data.daily.precipitation_probability_max[0] ?? 0,
      sunset: String(data.daily.sunset[0]).slice(11, 16),
    };
  } catch {
    return null;
  }
}

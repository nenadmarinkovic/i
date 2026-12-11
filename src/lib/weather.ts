import "server-only";

import { cacheLife } from "next/cache";

export const PLACE = {
  name: process.env.WEATHER_PLACE ?? "Vienna",
  latitude: Number(process.env.WEATHER_LATITUDE ?? 48.2082),
  longitude: Number(process.env.WEATHER_LONGITUDE ?? 16.3738),
};

export type Sky = "clear" | "partly" | "cloudy" | "fog" | "drizzle" | "rain" | "snow" | "storm";

export type Weather = {
  temperature: number;
  condition: string;
  sky: Sky;
  isDay: boolean;
  high: number;
  low: number;
  rainChance: number;
  sunset: string;
  hours: Array<{ hour: number; wet: boolean }>;
};

const CONDITIONS: Array<[number[], string, Sky]> = [
  [[0], "clear", "clear"],
  [[1], "mostly clear", "partly"],
  [[2], "partly cloudy", "partly"],
  [[3], "overcast", "cloudy"],
  [[45, 48], "foggy", "fog"],
  [[51, 53, 55, 56, 57], "drizzle", "drizzle"],
  [[61, 63, 66, 80, 81], "rain", "rain"],
  [[65, 67, 82], "heavy rain", "rain"],
  [[71, 73, 75, 77, 85, 86], "snow", "snow"],
  [[95, 96, 99], "thunderstorms", "storm"],
];

function condition(code: number): { condition: string; sky: Sky } {
  const match = CONDITIONS.find(([codes]) => codes.includes(code));
  return match ? { condition: match[1], sky: match[2] } : { condition: "unsettled", sky: "cloudy" };
}

export async function weather(): Promise<Weather | null> {
  "use cache";

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(PLACE.latitude),
    longitude: String(PLACE.longitude),
    current: "temperature_2m,weather_code,is_day",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunset",
    hourly: "precipitation_probability,precipitation",
    timezone: process.env.TZ || "auto",
    forecast_days: "1",
  }).toString();

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!response.ok) return failed();
    const data = await response.json();
    cacheLife({ stale: 300, revalidate: 900, expire: 3600 });
    return {
      temperature: Math.round(data.current.temperature_2m),
      ...condition(data.current.weather_code),
      isDay: data.current.is_day === 1,
      high: Math.round(data.daily.temperature_2m_max[0]),
      low: Math.round(data.daily.temperature_2m_min[0]),
      rainChance: data.daily.precipitation_probability_max[0] ?? 0,
      sunset: String(data.daily.sunset[0]).slice(11, 16),
      hours: (data.hourly?.time ?? []).map((time: string, i: number) => ({
        hour: Number(time.slice(11, 13)),
        wet: (data.hourly.precipitation[i] ?? 0) >= 0.2 || (data.hourly.precipitation_probability[i] ?? 0) >= 60,
      })),
    };
  } catch {
    return failed();
  }
}

function failed() {
  cacheLife({ stale: 30, revalidate: 60, expire: 120 });
  return null;
}

export function rainNote(forecast: Weather, now: Date) {
  const hour = now.getHours();
  const ahead = forecast.hours.filter((h) => h.hour >= hour);
  if (ahead.length === 0) return null;
  const pad = (n: number) => `${String(n).padStart(2, "0")}:00`;
  if (ahead[0].wet) {
    const dry = ahead.find((h) => !h.wet);
    return dry ? `Dry from ${pad(dry.hour)}` : "Rain for the rest of the day";
  }
  const wet = ahead.find((h) => h.wet);
  return wet ? `Rain from ${pad(wet.hour)}` : null;
}

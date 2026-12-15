import type { Weather } from "@/lib/weather";

export function ambient(forecast: Weather | null, now: Date) {
  if (!forecast) return null;
  const [h, m] = forecast.sunset.split(":").map(Number);
  const minutes = now.getHours() * 60 + now.getMinutes();
  const toSunset = h * 60 + m - minutes;
  if (["rain", "drizzle", "storm"].includes(forecast.sky)) return "oklch(0.62 0.12 238)";
  if (["snow", "fog"].includes(forecast.sky)) return "oklch(0.82 0.04 230)";
  if (toSunset > -30 && toSunset < 75 && forecast.sky !== "cloudy") return "oklch(0.72 0.16 48)";
  if (!forecast.isDay) return "oklch(0.5 0.13 275)";
  if (forecast.sky === "clear" || forecast.sky === "partly") return "oklch(0.84 0.13 82)";
  return "oklch(0.72 0.03 250)";
}

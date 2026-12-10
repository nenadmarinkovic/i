import {
  CloudAngledRainIcon,
  CloudAngledZapIcon,
  CloudFogIcon,
  CloudIcon,
  CloudLittleRainIcon,
  CloudSnowIcon,
  Moon02Icon,
  MoonCloudIcon,
  Sun03Icon,
  SunCloud02Icon,
} from "@hugeicons/core-free-icons";

import type { Sky } from "@/lib/weather";

export function skyIcon(sky: Sky, isDay: boolean) {
  switch (sky) {
    case "clear":
      return isDay ? Sun03Icon : Moon02Icon;
    case "partly":
      return isDay ? SunCloud02Icon : MoonCloudIcon;
    case "fog":
      return CloudFogIcon;
    case "drizzle":
      return CloudLittleRainIcon;
    case "rain":
      return CloudAngledRainIcon;
    case "snow":
      return CloudSnowIcon;
    case "storm":
      return CloudAngledZapIcon;
    default:
      return CloudIcon;
  }
}

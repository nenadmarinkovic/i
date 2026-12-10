import "server-only";

import { cacheLife } from "next/cache";

import { FALLBACK_BETA, MODEL, anthropic, hasAI } from "@/lib/ai";
import { chatContext } from "@/lib/chat-context";

const INSTRUCTIONS = `You write the summary of the day at the top of "i", a personal start page. The data block below has tasks, notes, focus and scroll time, goals, weather and tram departures.

Write exactly one short sentence, at most 15 words, in very simple everyday English: short common words, the way you would say it to a friend, no fancy or formal phrasing, addressed to the reader as "you", that sums up the day so far. Pick only what matters most; do not try to cover everything. Do not repeat numbers, they are shown next to the summary. No greeting, no lists, no emoji, no advice. Only use facts from the data.`;

export type Part = "morning" | "afternoon" | "evening";

export function partOfDay(date: Date): Part {
  const hour = date.getHours();
  return hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
}

export async function brief(today: string, part: Part): Promise<string | null> {
  "use cache";

  if (!hasAI()) {
    cacheLife({ stale: 60, revalidate: 300, expire: 600 });
    return null;
  }

  try {
    const context = await chatContext();
    const message = await anthropic().beta.messages.create({
      model: MODEL,
      max_tokens: 1000,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      output_config: { effort: "low" },
      system: INSTRUCTIONS,
      messages: [{ role: "user", content: `<data>\n${context}\n</data>\n\nWrite the ${part} brief for ${today}.` }],
    });
    const text = message.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("")
      .trim();
    if (!text || message.stop_reason === "refusal") {
      cacheLife({ stale: 60, revalidate: 300, expire: 600 });
      return null;
    }
    cacheLife({ stale: 300, revalidate: 3600, expire: 3 * 3600 });
    return text;
  } catch (error) {
    console.error("[brief]", error instanceof Error ? error.message : error);
    cacheLife({ stale: 60, revalidate: 300, expire: 600 });
    return null;
  }
}

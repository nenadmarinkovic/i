import "server-only";

import { cacheLife } from "next/cache";

import { FALLBACK_BETA, MODEL, anthropic, hasAI } from "@/lib/ai";
import { chatContext } from "@/lib/chat-context";

const INSTRUCTIONS = `You write the short brief at the top of "i", a personal start page. The data block below has today's todos, reminders, calendar, focus and scroll time, goals, weather and tram departures.

Write 2 or 3 plain sentences, at most 60 words, in English, addressed to the reader as "you". Say what matters for the rest of today, in this order of priority: overdue or due reminders and calendar events with their times, then rain if it is coming, then one line on yesterday's focus versus scroll or the goal streak when it is notable. Skip anything that is empty or ordinary. Do not list todos one by one. No greeting, no headings, no bullet points, no emoji, no advice beyond what the data supports. Only use facts from the data.`;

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
    cacheLife({ stale: 300, revalidate: 3 * 3600, expire: 6 * 3600 });
    return text;
  } catch (error) {
    console.error("[brief]", error instanceof Error ? error.message : error);
    cacheLife({ stale: 60, revalidate: 300, expire: 600 });
    return null;
  }
}

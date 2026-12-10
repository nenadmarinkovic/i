import "server-only";

import { cacheLife } from "next/cache";

import { FALLBACK_BETA, MODEL, anthropic, hasAI } from "@/lib/ai";
import { chatContext } from "@/lib/chat-context";

const INSTRUCTIONS = `You write the summary of the day at the top of "i", a personal start page. The data block below has tasks, notes, focus and scroll time, goals, weather and tram departures.

Write 3 or 4 plain sentences, at most 80 words, in English, addressed to the reader as "you". Cover, in this order: how the day has gone so far, what needs to be done soon (overdue tasks first, then what is due today and in the next three days, with days and times, naming at most three items), then one short remark on focus and scrolling compared with the focus goal, the scroll budget and yesterday, naming the site that took most scroll time. The exact focus and scroll minutes are shown right next to the summary, so describe them in words (on track, behind, over budget, more than yesterday) instead of repeating the numbers. Skip anything empty. Match the time of day: in the evening, look back and point to tomorrow. Do not list undated tasks one by one and do not mention notes unless one is clearly about today. No greeting, no headings, no bullet points, no emoji, no advice beyond what the data supports. Only use facts from the data; round times the way the data writes them.`;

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

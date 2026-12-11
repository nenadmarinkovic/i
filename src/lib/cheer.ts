import "server-only";

import { FALLBACK, MODEL, anthropic, hasAI } from "@/lib/ai";
import { localDay, startOfDay } from "@/lib/dates";
import { task, tasks } from "@/lib/tasks";

const INSTRUCTIONS = `Someone just ticked off a task in their personal daily organizer. Write one short line about it.

Use very simple everyday English: short common words, the way a friend would say it out loud. Be calm and plain. Say something true and specific about this task, or about how the day is going. No jokes, no wordplay, no metaphors, no big words, no praise like "great job" or "well done", no exclamation marks, no emoji. At most 12 words, one sentence. Do not repeat the task text word for word. Write in English, even when the task is in another language.`;

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

export async function cheer(id: string): Promise<string | null> {
  if (!hasAI()) return null;
  const done = task(id);
  if (!done || !done.done) return null;

  const now = new Date();
  const today = localDay(now);
  const all = tasks(startOfDay(now));
  const doneToday = all.filter((t) => t.done).length;
  const openToday = all.filter((t) => !t.done && t.day !== null && t.day <= today).length;

  const facts = [
    `Just finished: ${done.text}`,
    done.project && `Project: ${done.project}`,
    done.day && done.day < today && `It was ${daysBetween(done.day, today)} days overdue.`,
    done.repeat && `It repeats (${done.repeat}).`,
    `Tasks finished today, including this one: ${doneToday}.`,
    openToday === 0 ? "Nothing else is due today." : `Other tasks still due today: ${openToday}.`,
    `It is ${now.toLocaleDateString("en-GB", { weekday: "long" })}, ${now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.`,
  ].filter(Boolean);

  try {
    const message = await anthropic().beta.messages.create({
      model: MODEL,
      max_tokens: 1000,
      ...FALLBACK,
      output_config: { effort: "low" },
      system: INSTRUCTIONS,
      messages: [{ role: "user", content: facts.join("\n") }],
    });
    if (message.stop_reason === "refusal") return null;
    const text = message.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join(" ")
      .replace(/^["“]|["”]$/g, "")
      .trim();
    return text || null;
  } catch (error) {
    console.error("cheer failed", error);
    return null;
  }
}

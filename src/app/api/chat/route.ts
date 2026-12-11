import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

import { FALLBACK_BETA, MODEL, anthropic, describeError, hasAI } from "@/lib/ai";
import { getAuthedFromCookie } from "@/lib/auth-server";
import { chatContext } from "@/lib/chat-context";
import { STATUS, TOOLS, isTool, runTool } from "@/lib/chat-tools";

const RequestSchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(8000) }))
    .min(1)
    .max(30),
});

export type ChatEvent =
  | { type: "text"; text: string }
  | { type: "status"; text: string }
  | { type: "changed" }
  | { type: "error"; text: string }
  | { type: "done" };

const MAX_STEPS = 8;

const INSTRUCTIONS = `You are the assistant inside "i", Nenad's personal start page and daily organizer. It tracks his tasks (with optional dates, times and repeats), his notes, focus sessions (from his Focus menu bar app), mindless scrolling time on a few sites, the weather in Vienna and tram departures near home.

The data block below is everything you know about him. Answer only from it; when something is not in the data, say so plainly. Do not invent tasks, times or numbers. When you add up or compare times, do the math carefully from the daily lines.

Keep answers short: this is a small chat window. Usually 1–3 sentences, or up to 5 short bullet points. No headings, no intro, no closing offer. Go longer only when he asks for detail.

You can change things with your tools: add, update, tick off or delete tasks, add notes, and start or stop focus on his Mac. Act when he asks for a change; don't ask for confirmation unless it is unclear which task he means. Use the task ids from the data. Delete only when he says delete or remove; "done", "finished" or "tick off" means set_task_done. Never change anything he did not ask for. After a change, say in one short sentence what you did.

Reply in the language he writes in.`;

export async function POST(request: Request) {
  if (!(await getAuthedFromCookie())) return new Response("Unauthorized", { status: 401 });

  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });

  const encoder = new TextEncoder();
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort());

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: ChatEvent) => {
        if (abort.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          abort.abort();
        }
      };

      try {
        if (!hasAI()) {
          emit({ type: "error", text: "AI is not set up: add ANTHROPIC_API_KEY to .env.local." });
        } else {
          const context = await chatContext();
          const messages: Anthropic.Beta.BetaMessageParam[] = parsed.data.messages.map((m) => ({ role: m.role, content: m.content }));

          let wrote = false;

          for (let step = 0; step < MAX_STEPS; step++) {
            const response = anthropic().beta.messages.stream(
              {
                model: MODEL,
                max_tokens: 4000,
                betas: [FALLBACK_BETA],
                fallbacks: "default",
                output_config: { effort: "low" },
                system: [
                  { type: "text", text: INSTRUCTIONS, cache_control: { type: "ephemeral" } },
                  { type: "text", text: `<data>\n${context}\n</data>` },
                ],
                tools: TOOLS,
                messages,
              },
              { signal: abort.signal },
            );

            let started = false;
            response.on("text", (text) => {
              if (!started && wrote) emit({ type: "text", text: "\n\n" });
              started = wrote = true;
              emit({ type: "text", text });
            });

            const final = await response.finalMessage();
            if (final.stop_reason === "refusal") {
              emit({ type: "error", text: "I can't answer that." });
              break;
            }
            if (final.stop_reason !== "tool_use") break;

            const calls = final.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
            messages.push({ role: "assistant", content: final.content });

            const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
            let changed = false;
            for (const call of calls) {
              emit({ type: "status", text: isTool(call.name) ? STATUS[call.name] : "Working" });
              let result: ReturnType<typeof runTool>;
              try {
                result = runTool(call.name, call.input);
              } catch (error) {
                console.error("[chat tool]", call.name, error);
                result = { content: "That failed.", isError: true };
              }
              changed ||= Boolean(result.changed);
              results.push({ type: "tool_result", tool_use_id: call.id, content: result.content, is_error: result.isError });
            }
            if (changed) emit({ type: "changed" });
            messages.push({ role: "user", content: results });
          }
        }
      } catch (error) {
        if (!abort.signal.aborted) {
          console.error("[chat]", error);
          emit({ type: "error", text: describeError(error) });
        }
      }

      emit({ type: "done" });
      try {
        controller.close();
      } catch {}
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}

import "server-only";

import Anthropic from "@anthropic-ai/sdk";

export const MODEL = process.env.I_MODEL || "claude-haiku-5-5";

export const FALLBACK = MODEL.startsWith("claude-haiku")
  ? {}
  : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const };

export function hasAI(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE);
}

export function anthropic(): Anthropic {
  return new Anthropic();
}

export function describeError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return "The AI key is not valid.";
  if (error instanceof Anthropic.RateLimitError) return "The AI is busy right now, try again in a minute.";
  if (error instanceof Anthropic.APIError) return `AI error ${error.status ?? ""}`.trim();
  return "The answer failed.";
}

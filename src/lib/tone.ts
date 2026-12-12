export type Tone = "alert" | "caution" | "live" | "positive";

export const TONE_INK: Record<Tone, string> = {
  alert: "text-alert-ink",
  caution: "text-caution-ink",
  live: "text-live-ink",
  positive: "text-positive-ink",
};

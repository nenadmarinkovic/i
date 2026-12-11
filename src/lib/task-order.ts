import { isOverdue } from "@/lib/when";

type Ranked = { day: string | null; time: string | null; priority: number; position: number | null; done: boolean };

export function rankTasks<T extends Ranked>(items: T[], today: string, now: string): T[] {
  const rank = (t: T) => (isOverdue(t, today, now) ? 0 : t.day === today ? 1 : t.day === null ? 2 : 3);
  return [...items].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.position ?? Infinity) - (b.position ?? Infinity) ||
      (a.day ?? "").localeCompare(b.day ?? "") ||
      (a.time ?? "99").localeCompare(b.time ?? "99") ||
      b.priority - a.priority,
  );
}

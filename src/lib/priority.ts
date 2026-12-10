export type Priority = 0 | 1 | 2 | 3;

export const PRIORITIES: Array<{ value: Exclude<Priority, 0>; label: string; short: string }> = [
  { value: 3, label: "High", short: "High" },
  { value: 2, label: "Medium", short: "Med" },
  { value: 1, label: "Low", short: "Low" },
];

export function isPriority(value: unknown): value is Priority {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

export function priorityLabel(value: Priority) {
  return PRIORITIES.find((p) => p.value === value)?.label ?? "No priority";
}

export function priorityTone(value: Priority) {
  return value === 3 ? "text-signal" : value === 2 ? "text-foreground" : value === 1 ? "text-sky-600 dark:text-sky-400" : "text-faint";
}

export function parsePriority(input: string): { text: string; priority: Priority | null } {
  const match = /(^|\s)(!{1,3}|!(?:high|h|medium|med|m|low|l)|p([123]))(?=\s|$)/i.exec(input);
  if (!match) return { text: input, priority: null };
  const token = match[2].toLowerCase();
  const priority: Priority = match[3]
    ? ((4 - Number(match[3])) as Priority)
    : /^!+$/.test(token)
      ? (token.length as Priority)
      : token.startsWith("!h")
        ? 3
        : token.startsWith("!m")
          ? 2
          : 1;
  return { text: (input.slice(0, match.index) + " " + input.slice(match.index + match[0].length)).replace(/\s+/g, " ").trim(), priority };
}

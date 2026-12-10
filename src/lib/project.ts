export function cleanProject(value: unknown) {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim().slice(0, 40);
  return name || null;
}

export function parseProject(input: string): { text: string; project: string | null } {
  const match = /(^|\s)#([\p{L}\p{N}][\p{L}\p{N}_-]*)(?=\s|$)/u.exec(input);
  if (!match) return { text: input, project: null };
  return {
    text: (input.slice(0, match.index) + " " + input.slice(match.index + match[0].length)).replace(/\s+/g, " ").trim(),
    project: match[2].replace(/[_-]+/g, " "),
  };
}

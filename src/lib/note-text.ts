export function splitNote(body: string) {
  const end = body.indexOf("\n");
  if (end === -1) return { title: body, text: "" };
  return {
    title: body.slice(0, end),
    text: body.slice(end + 1).replace(/^\n+/, ""),
  };
}

export function joinNote(title: string, text: string) {
  return text ? `${title}\n\n${text}` : title;
}

export function noteParts(body: string) {
  const lines = body
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  return {
    title: lines[0]?.slice(0, 120) ?? "Untitled",
    preview: lines.slice(1).join(" ").slice(0, 160),
  };
}

export function noteTime(iso: string, now: number) {
  const date = new Date(iso);
  const today = new Date(now);
  if (date.toDateString() === today.toDateString())
    return date.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
    });
  const days = Math.round(
    (new Date(today.toDateString()).getTime() -
      new Date(date.toDateString()).getTime()) /
      86_400_000,
  );
  if (days === 1) return "Yesterday";
  if (days < 7) return date.toLocaleDateString("en-GB", { weekday: "short" });
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
}

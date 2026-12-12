export type ImapLine = { text: string; literals: Buffer[] };

const LITERAL = /\{(\d+)\+?\}$/;

export function readLines(buffer: Buffer): { lines: ImapLine[]; rest: number } {
  const lines: ImapLine[] = [];
  let pos = 0;
  let start = 0;
  let text = "";
  let literals: Buffer[] = [];
  while (true) {
    const end = buffer.indexOf("\r\n", pos);
    if (end === -1) break;
    const part = buffer.toString("utf8", pos, end);
    const literal = LITERAL.exec(part);
    if (literal) {
      const size = Number(literal[1]);
      const from = end + 2;
      if (from + size > buffer.length) break;
      text += part;
      literals.push(buffer.subarray(from, from + size));
      pos = from + size;
      continue;
    }
    lines.push({ text: text + part, literals });
    text = "";
    literals = [];
    pos = end + 2;
    start = pos;
  }
  return { lines, rest: start };
}

export function quote(value: string) {
  return `"${value.replace(/[\\"]/g, (c) => `\\${c}`)}"`;
}

export function searchIds(lines: ImapLine[]): number[] {
  return lines
    .filter((line) => line.text.startsWith("* SEARCH"))
    .flatMap((line) => line.text.slice(8).trim().split(/\s+/))
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function internalDate(value: string): string | null {
  const m = /^\s*(\d{1,2})-(\w{3})-(\d{4}) (\d\d):(\d\d):(\d\d) ([+-])(\d\d)(\d\d)/.exec(value);
  if (!m) return null;
  const month = MONTHS.indexOf(m[2]);
  if (month === -1) return null;
  const offset = (m[7] === "-" ? -1 : 1) * (Number(m[8]) * 60 + Number(m[9]));
  const utc = Date.UTC(Number(m[3]), month, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6])) - offset * 60_000;
  return new Date(utc).toISOString();
}

function decodeBytes(bytes: Uint8Array, charset: string) {
  try {
    return new TextDecoder(charset.toLowerCase()).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

export function decodeWords(value: string): string {
  return value
    .replace(/(=\?[^?]+\?[BbQq]\?[^?]*\?=)\s+(?==\?)/g, "$1")
    .replace(/=\?([^?*]+)(?:\*[^?]*)?\?([BbQq])\?([^?]*)\?=/g, (_, charset: string, encoding: string, text: string) => {
      if (encoding.toUpperCase() === "B") return decodeBytes(Buffer.from(text, "base64"), charset);
      const bytes: number[] = [];
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (c === "_") bytes.push(0x20);
        else if (c === "=" && /^[0-9A-Fa-f]{2}$/.test(text.slice(i + 1, i + 3))) {
          bytes.push(parseInt(text.slice(i + 1, i + 3), 16));
          i += 2;
        } else bytes.push(c.charCodeAt(0));
      }
      return decodeBytes(Uint8Array.from(bytes), charset);
    });
}

export function headers(raw: Buffer | string): Record<string, string> {
  const text = (typeof raw === "string" ? raw : raw.toString("utf8")).replace(/\r?\n[ \t]+/g, " ");
  const result: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    if (!(key in result)) result[key] = decodeWords(line.slice(colon + 1).trim());
  }
  return result;
}

export function sender(from: string): string {
  const named = /^\s*"?(.*?)"?\s*<([^>]+)>/.exec(from);
  if (named) return named[1].trim() || named[2].trim();
  return from.trim();
}

export type MailMessage = { uid: number; from: string; subject: string; received: string | null };

export function fetchedMessages(lines: ImapLine[]): MailMessage[] {
  const messages: MailMessage[] = [];
  for (const line of lines) {
    if (!/^\* \d+ FETCH /.test(line.text)) continue;
    const uid = Number(/\bUID (\d+)/.exec(line.text)?.[1]);
    if (!Number.isInteger(uid)) continue;
    const date = /\bINTERNALDATE "([^"]+)"/.exec(line.text)?.[1];
    const fields = line.literals[0] ? headers(line.literals[0]) : {};
    messages.push({
      uid,
      from: sender(fields.from ?? "") || "Unknown sender",
      subject: fields.subject?.trim() || "(no subject)",
      received: date ? internalDate(date) : null,
    });
  }
  return messages.sort((a, b) => b.uid - a.uid);
}

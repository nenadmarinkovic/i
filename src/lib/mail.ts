import "server-only";

import { cacheLife } from "next/cache";
import { connect, type TLSSocket } from "node:tls";

import { fetchedMessages, quote, readLines, searchIds, type ImapLine, type MailMessage } from "@/lib/mail-parse";

export type Inbox = { address: string; url: string; unread: number; latest: MailMessage[] };

const LATEST = 5;
const TIMEOUT_MS = 8000;

export const MAIL_URL = process.env.MAIL_URL?.trim() || "https://webmail.migadu.com";

function mailConfig() {
  const user = process.env.MAIL_USER?.trim();
  const password = process.env.MAIL_PASSWORD;
  if (!user || !password) return null;
  return { user, password, host: process.env.MAIL_HOST?.trim() || "imap.migadu.com", port: Number(process.env.MAIL_PORT) || 993 };
}

class Imap {
  private buffer = Buffer.alloc(0);
  private wake: (() => void) | null = null;
  private failure: Error | null = null;
  private count = 0;

  constructor(private socket: TLSSocket) {
    socket.on("data", (chunk: Buffer) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      this.wake?.();
    });
    const fail = (error: Error) => {
      this.failure ??= error;
      this.wake?.();
    };
    socket.on("error", fail);
    socket.on("close", () => fail(new Error("connection closed")));
  }

  private async until(done: (lines: ImapLine[]) => boolean): Promise<ImapLine[]> {
    const collected: ImapLine[] = [];
    while (true) {
      const { lines, rest } = readLines(this.buffer);
      this.buffer = this.buffer.subarray(rest);
      collected.push(...lines);
      if (done(collected)) return collected;
      if (this.failure) throw this.failure;
      await new Promise<void>((resolve) => (this.wake = resolve));
      this.wake = null;
    }
  }

  greeting() {
    return this.until((lines) => lines.some((line) => line.text.startsWith("* ")));
  }

  async run(command: string): Promise<ImapLine[]> {
    const tag = `a${++this.count}`;
    this.socket.write(`${tag} ${command}\r\n`);
    const lines = await this.until((all) => all.some((line) => line.text.startsWith(`${tag} `)));
    const status = lines.find((line) => line.text.startsWith(`${tag} `))!.text.slice(tag.length + 1);
    if (!status.startsWith("OK")) throw new Error(`IMAP ${command.split(" ")[0]} failed: ${status}`);
    return lines;
  }
}

async function check(config: NonNullable<ReturnType<typeof mailConfig>>): Promise<Inbox> {
  const socket = connect({ host: config.host, port: config.port, servername: config.host });
  socket.setTimeout(TIMEOUT_MS, () => socket.destroy(new Error("IMAP timed out")));
  const imap = new Imap(socket);
  try {
    await imap.greeting();
    await imap.run(`LOGIN ${quote(config.user)} ${quote(config.password)}`);
    await imap.run("EXAMINE INBOX");
    const unseen = searchIds(await imap.run("UID SEARCH UNSEEN")).sort((a, b) => a - b);
    const recent = unseen.slice(-LATEST);
    const latest = recent.length
      ? fetchedMessages(await imap.run(`UID FETCH ${recent.join(",")} (UID INTERNALDATE BODY.PEEK[HEADER.FIELDS (FROM SUBJECT)])`))
      : [];
    await imap.run("LOGOUT").catch(() => null);
    return { address: config.user, url: MAIL_URL, unread: unseen.length, latest };
  } finally {
    socket.destroy();
  }
}

export async function inbox(): Promise<Inbox | null> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 600 });

  const config = mailConfig();
  if (!config) return null;
  try {
    return await check(config);
  } catch (error) {
    console.error("Mail check failed:", error instanceof Error ? error.message : error);
    return null;
  }
}

export function inboxWithin(ms: number): Promise<Inbox | null> {
  return Promise.race([
    inbox().catch(() => null),
    new Promise<null>((done) => setTimeout(() => done(null), ms)),
  ]);
}

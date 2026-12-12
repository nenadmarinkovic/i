import "server-only";

import { ImapFlow, type FetchMessageObject, type MessageStructureObject } from "imapflow";
import { simpleParser, type AddressObject, type ParsedMail } from "mailparser";
import { cacheLife, cacheTag } from "next/cache";
import { createTransport } from "nodemailer";
import MailComposer from "nodemailer/lib/mail-composer";

export const MAIL_TAG = "mail";

export type Role = "inbox" | "drafts" | "sent" | "archive" | "junk" | "trash";

export type Folder = { path: string; name: string; role: Role | null; total: number; unread: number };

export type Address = { name: string; address: string };

export type Summary = {
  uid: number;
  from: Address;
  to: Address[];
  subject: string;
  date: string;
  seen: boolean;
  answered: boolean;
  hasAttachments: boolean;
};

export type Attachment = { index: number; filename: string; contentType: string; size: number };

export type Message = Summary & {
  cc: Address[];
  replyTo: Address[];
  messageId: string | null;
  references: string[];
  text: string;
  html: boolean;
  remoteImages: boolean;
  attachments: Attachment[];
};

export type Listing = { folder: Folder; messages: Summary[]; query: string; truncated: boolean };

export type Inbox = { address: string; unread: number };

export type Draft = {
  to: string;
  cc: string;
  subject: string;
  text: string;
  inReplyTo: string | null;
  references: string[];
  answered: { folder: string; uid: number } | null;
};

const PAGE = 60;
const ROLES: Record<string, Role> = {
  "\\Inbox": "inbox",
  "\\Drafts": "drafts",
  "\\Sent": "sent",
  "\\Archive": "archive",
  "\\All": "archive",
  "\\Junk": "junk",
  "\\Trash": "trash",
};
const ORDER: Role[] = ["inbox", "drafts", "sent", "archive", "junk", "trash"];

export function mailConfig() {
  const user = process.env.MAIL_USER?.trim();
  const password = process.env.MAIL_PASSWORD;
  if (!user || !password) return null;
  return {
    user,
    password,
    name: process.env.MAIL_NAME?.trim() || "",
    imap: process.env.MAIL_HOST?.trim() || "imap.migadu.com",
    imapPort: Number(process.env.MAIL_PORT) || 993,
    smtp: process.env.MAIL_SMTP_HOST?.trim() || "smtp.migadu.com",
    smtpPort: Number(process.env.MAIL_SMTP_PORT) || 465,
  };
}

function config() {
  const found = mailConfig();
  if (!found) throw new Error("Mail is not set up");
  return found;
}

async function withClient<T>(run: (client: ImapFlow) => Promise<T>): Promise<T> {
  const { user, password, imap, imapPort } = config();
  const client = new ImapFlow({
    host: imap,
    port: imapPort,
    secure: true,
    auth: { user, pass: password },
    logger: false,
    connectionTimeout: 10_000,
    greetingTimeout: 8_000,
    socketTimeout: 30_000,
  });
  client.on("error", () => {});
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.logout().catch(() => client.close());
  }
}

async function inFolder<T>(client: ImapFlow, path: string, readOnly: boolean, run: () => Promise<T>) {
  const lock = await client.getMailboxLock(path, { readOnly });
  try {
    return await run();
  } finally {
    lock.release();
  }
}

function address(list: { name?: string; address?: string }[] | undefined): Address[] {
  return (list ?? []).map((a) => ({ name: a.name?.trim() ?? "", address: a.address?.trim() ?? "" }));
}

function parsedAddress(value: AddressObject | AddressObject[] | undefined): Address[] {
  const groups = Array.isArray(value) ? value : value ? [value] : [];
  return groups.flatMap((g) => address(g.value.map((v) => ({ name: v.name, address: v.address }))));
}

function hasAttachment(node: MessageStructureObject | undefined): boolean {
  if (!node) return false;
  if (node.disposition === "attachment") return true;
  return (node.childNodes ?? []).some(hasAttachment);
}

function isoDate(value: Date | string | undefined) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : new Date(0).toISOString();
}

function summary(message: FetchMessageObject): Summary {
  const envelope = message.envelope;
  const flags = message.flags ?? new Set<string>();
  return {
    uid: message.uid,
    from: address(envelope?.from)[0] ?? { name: "", address: "" },
    to: address(envelope?.to),
    subject: envelope?.subject?.trim() || "",
    date: isoDate(envelope?.date ?? message.internalDate),
    seen: flags.has("\\Seen"),
    answered: flags.has("\\Answered"),
    hasAttachments: hasAttachment(message.bodyStructure),
  };
}

async function listFolders(client: ImapFlow): Promise<Folder[]> {
  const found = await client.list({ statusQuery: { messages: true, unseen: true } });
  const folders = found
    .filter((f) => !f.flags.has("\\Noselect"))
    .map((f) => {
      const role = f.path.toUpperCase() === "INBOX" ? "inbox" : (f.specialUse && ROLES[f.specialUse]) || null;
      return {
        path: f.path,
        name: role === "inbox" ? "Inbox" : role === "junk" ? "Spam" : f.name,
        role,
        total: f.status?.messages ?? 0,
        unread: f.status?.unseen ?? 0,
      } satisfies Folder;
    });
  const rank = (f: Folder) => (f.role ? ORDER.indexOf(f.role) : ORDER.length);
  return folders.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export async function mailbox(path: string, query: string): Promise<{ folders: Folder[]; listing: Listing }> {
  return withClient(async (client) => {
    const folders = await listFolders(client);
    const folder = folders.find((f) => f.path === path) ?? folders.find((f) => f.role === "inbox") ?? folders[0];
    const messages = await inFolder(client, folder.path, true, async () => {
      const q = query.trim();
      let uids: number[];
      if (q) {
        uids = ((await client.search({ or: [{ from: q }, { to: q }, { subject: q }, { body: q }] }, { uid: true })) || []) as number[];
      } else {
        uids = ((await client.search({ all: true }, { uid: true })) || []) as number[];
      }
      uids.sort((a, b) => a - b);
      const page = uids.slice(-PAGE);
      if (page.length === 0) return { list: [], truncated: false };
      const list = await client.fetchAll(page.join(","), { uid: true, envelope: true, flags: true, internalDate: true, bodyStructure: true }, { uid: true });
      return { list: list.map(summary).sort((a, b) => b.uid - a.uid), truncated: uids.length > page.length };
    });
    return { folders, listing: { folder, messages: messages.list, query, truncated: messages.truncated } };
  });
}

const parsedCache = new Map<string, { parsed: ParsedMail; flags: Set<string> }>();

async function loadMessage(client: ImapFlow, path: string, uid: number) {
  const key = `${path}:${uid}`;
  const cached = parsedCache.get(key);
  if (cached) return cached;
  const found = await client.fetchOne(String(uid), { uid: true, source: true, flags: true }, { uid: true });
  if (!found || !found.source) throw new Error("Message not found");
  const value = { parsed: await simpleParser(found.source), flags: found.flags ?? new Set<string>() };
  parsedCache.set(key, value);
  while (parsedCache.size > 20) parsedCache.delete(parsedCache.keys().next().value!);
  return value;
}

function textFromHtml(html: string) {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const REMOTE = /<img[^>]+src\s*=\s*["']?\s*https?:|url\(\s*["']?\s*https?:/i;

export async function openMessage(path: string, uid: number): Promise<Message> {
  return withClient((client) =>
    inFolder(client, path, false, async () => {
      const { parsed, flags } = await loadMessage(client, path, uid);
      if (!flags.has("\\Seen")) {
        await client.messageFlagsAdd(String(uid), ["\\Seen"], { uid: true });
        flags.add("\\Seen");
      }
      const html = typeof parsed.html === "string" ? parsed.html : "";
      const references = Array.isArray(parsed.references) ? parsed.references : parsed.references ? [parsed.references] : [];
      return {
        uid,
        from: parsedAddress(parsed.from)[0] ?? { name: "", address: "" },
        to: parsedAddress(parsed.to),
        cc: parsedAddress(parsed.cc),
        replyTo: parsedAddress(parsed.replyTo),
        subject: parsed.subject?.trim() || "",
        date: isoDate(parsed.date),
        seen: true,
        answered: flags.has("\\Answered"),
        hasAttachments: parsed.attachments.some((a) => !a.related),
        messageId: parsed.messageId ?? null,
        references,
        text: parsed.text?.trim() || textFromHtml(html),
        html: html.length > 0,
        remoteImages: REMOTE.test(html),
        attachments: parsed.attachments.flatMap((a, index) =>
          a.related ? [] : [{ index, filename: a.filename || "attachment", contentType: a.contentType, size: a.size }],
        ),
      } satisfies Message;
    }),
  );
}

export async function messageBody(path: string, uid: number) {
  return withClient((client) =>
    inFolder(client, path, true, async () => {
      const { parsed } = await loadMessage(client, path, uid);
      return { html: typeof parsed.html === "string" ? parsed.html : null, text: parsed.text ?? "" };
    }),
  );
}

export async function attachment(path: string, uid: number, index: number) {
  return withClient((client) =>
    inFolder(client, path, true, async () => {
      const { parsed } = await loadMessage(client, path, uid);
      const found = parsed.attachments[index];
      if (!found) throw new Error("Attachment not found");
      return { filename: found.filename || "attachment", contentType: found.contentType, content: found.content };
    }),
  );
}

export async function setSeen(path: string, uids: number[], seen: boolean) {
  await withClient((client) =>
    inFolder(client, path, false, async () => {
      const range = uids.join(",");
      if (seen) await client.messageFlagsAdd(range, ["\\Seen"], { uid: true });
      else await client.messageFlagsRemove(range, ["\\Seen"], { uid: true });
      for (const uid of uids) parsedCache.get(`${path}:${uid}`)?.flags[seen ? "add" : "delete"]("\\Seen");
    }),
  );
}

export async function moveTo(path: string, uids: number[], role: "inbox" | "archive" | "junk" | "trash") {
  await withClient(async (client) => {
    const folders = await listFolders(client);
    const source = folders.find((f) => f.path === path);
    const target = folders.find((f) => f.role === role);
    await inFolder(client, path, false, async () => {
      const range = uids.join(",");
      if (role === "trash" && (source?.role === "trash" || !target)) await client.messageDelete(range, { uid: true });
      else if (target && target.path !== path) await client.messageMove(range, target.path, { uid: true });
      else if (!target && role === "archive") throw new Error("No archive folder");
      else if (!target && role === "junk") throw new Error("No spam folder");
    });
    for (const uid of uids) parsedCache.delete(`${path}:${uid}`);
  });
}

function recipients(value: string) {
  return value
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

function valid(list: string[]) {
  return list.every((entry) => EMAIL.test(/<([^>]+)>\s*$/.exec(entry)?.[1] ?? entry));
}

export async function send(draft: Draft) {
  const { user, password, name, smtp, smtpPort } = config();
  const to = recipients(draft.to);
  const cc = recipients(draft.cc);
  if (to.length === 0) throw new Error("Add someone to send to");
  if (!valid([...to, ...cc])) throw new Error("One of the addresses looks wrong");

  const mail = {
    from: name ? { name, address: user } : user,
    to,
    cc: cc.length ? cc : undefined,
    subject: draft.subject.trim(),
    text: draft.text,
    inReplyTo: draft.inReplyTo ?? undefined,
    references: draft.references.length ? draft.references : undefined,
  };
  const raw = await new MailComposer(mail).compile().build();
  const transport = createTransport({ host: smtp, port: smtpPort, secure: true, auth: { user, pass: password } });
  await transport.sendMail({ envelope: { from: user, to: [...to, ...cc].map((r) => /<([^>]+)>\s*$/.exec(r)?.[1] ?? r) }, raw });

  await withClient(async (client) => {
    const folders = await listFolders(client);
    const sent = folders.find((f) => f.role === "sent");
    if (sent) await client.append(sent.path, raw, ["\\Seen"]);
    if (draft.answered) {
      const { folder, uid } = draft.answered;
      await inFolder(client, folder, false, () => client.messageFlagsAdd(String(uid), ["\\Answered"], { uid: true }));
    }
  }).catch((error) => console.error("Sent, but could not file it:", error instanceof Error ? error.message : error));
}

export async function inbox(): Promise<Inbox | null> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 600 });
  cacheTag(MAIL_TAG);

  const found = mailConfig();
  if (!found) return null;
  try {
    const status = await withClient((client) => client.status("INBOX", { unseen: true }));
    return { address: found.user, unread: status ? (status.unseen ?? 0) : 0 };
  } catch (error) {
    console.error("Mail check failed:", error instanceof Error ? error.message : error);
    return null;
  }
}

const FRESH_MS = 6 * 60 * 60 * 1000;

export async function recentUnread(): Promise<{ uid: number; from: string; subject: string }[]> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 600 });
  cacheTag(MAIL_TAG);

  if (!mailConfig()) return [];
  const sinceMs = Date.now() - FRESH_MS;
  try {
    return await withClient((client) =>
      inFolder(client, "INBOX", true, async () => {
        const uids = ((await client.search({ seen: false, since: new Date(sinceMs) }, { uid: true })) || []) as number[];
        const recent = uids.sort((a, b) => a - b).slice(-5);
        if (recent.length === 0) return [];
        const list = await client.fetchAll(recent.join(","), { uid: true, envelope: true, internalDate: true }, { uid: true });
        return list
          .filter((m) => m.internalDate && new Date(m.internalDate).getTime() >= sinceMs)
          .map((m) => {
            const from = address(m.envelope?.from)[0];
            return { uid: m.uid, from: from?.name || from?.address || "Unknown sender", subject: m.envelope?.subject?.trim() || "(no subject)" };
          });
      }),
    );
  } catch (error) {
    console.error("Mail check failed:", error instanceof Error ? error.message : error);
    return [];
  }
}

export function inboxWithin(ms: number): Promise<Inbox | null> {
  return Promise.race([inbox().catch(() => null), new Promise<null>((done) => setTimeout(() => done(null), ms))]);
}

import "server-only";

import {
  ImapFlow,
  type FetchMessageObject,
  type MessageStructureObject,
} from "imapflow";
import { simpleParser, type AddressObject, type ParsedMail } from "mailparser";
import { cacheLife, cacheTag } from "next/cache";
import iconv from "iconv-lite";
import { decode as decodeQp } from "libqp";
import { createTransport } from "nodemailer";
import MailComposer from "nodemailer/lib/mail-composer";

export const MAIL_TAG = "mail";

export type Role = "inbox" | "drafts" | "sent" | "archive" | "junk" | "trash";

export type Folder = {
  path: string;
  name: string;
  role: Role | null;
  total: number;
  unread: number;
};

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
  preview: string;
};

export type Attachment = {
  index: number;
  filename: string;
  contentType: string;
  size: number;
};

export type Message = Summary & {
  cc: Address[];
  replyTo: Address[];
  messageId: string | null;
  references: string[];
  text: string;
  html: boolean;
  darkable: boolean;
  remoteImages: boolean;
  attachments: Attachment[];
};

export type Listing = {
  folder: Folder;
  messages: Summary[];
  query: string;
  truncated: boolean;
  limit: number;
};

export type Moved = { from: string; to: string; uids: number[] } | null;

export type Inbox = { address: string; unread: number };

export type Draft = {
  to: string;
  cc: string;
  subject: string;
  text: string;
  html: string;
  inReplyTo: string | null;
  references: string[];
  answered: { folder: string; uid: number } | null;
  saved: { folder: string; uid: number } | null;
};

export const PAGE = 60;
const MAX_PAGE = 600;
const PREVIEW_BYTES = 2048;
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
    smtpPort: Number(process.env.MAIL_SMTP_PORT) || 587,
  };
}

function config() {
  const found = mailConfig();
  if (!found) throw new Error("Mail is not set up");
  return found;
}

type Shared = {
  client: Promise<ImapFlow> | null;
  idle: ReturnType<typeof setTimeout> | null;
  pausedUntil?: number;
  pauseReason?: string;
};

const IDLE_MS = 5 * 60 * 1000;
const AUTH_PAUSE_MS = 15 * 60 * 1000;
const NETWORK_PAUSE_MS = 2 * 60 * 1000;
const shared: Shared = ((globalThis as { __imap?: Shared }).__imap ??= {
  client: null,
  idle: null,
});

function connect() {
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
  const ready = client.connect().then(() => client);
  shared.client = ready;
  const forget = () => {
    if (shared.client === ready) shared.client = null;
  };
  client.on("close", forget);
  ready.catch(forget);
  return ready;
}

function closeLater() {
  if (shared.idle) clearTimeout(shared.idle);
  shared.idle = setTimeout(() => {
    const client = shared.client;
    shared.client = null;
    client?.then((c) => c.logout()).catch(() => {});
  }, IDLE_MS);
  shared.idle.unref?.();
}

function failure(error: unknown) {
  const reason = (error as { responseText?: unknown } | null)?.responseText;
  if (typeof reason === "string" && reason) return reason;
  return error instanceof Error ? error.message : String(error);
}

async function open() {
  if (Date.now() < (shared.pausedUntil ?? 0)) {
    throw new Error(
      `${shared.pauseReason ?? "Login failed"}, paused until ${new Date(shared.pausedUntil!).toLocaleTimeString("en-GB")}`,
    );
  }
  try {
    return await connect();
  } catch (error) {
    const auth = Boolean(
      (error as { authenticationFailed?: boolean } | null)
        ?.authenticationFailed,
    );
    shared.pausedUntil = Date.now() + (auth ? AUTH_PAUSE_MS : NETWORK_PAUSE_MS);
    shared.pauseReason = failure(error);
    throw error;
  }
}

async function withClient<T>(
  run: (client: ImapFlow) => Promise<T>,
): Promise<T> {
  let client = await (shared.client ?? open());
  if (!client.usable) client = await open();
  try {
    return await run(client);
  } catch (error) {
    if (client.usable) throw error;
    return await run(await open());
  } finally {
    closeLater();
  }
}

async function inFolder<T>(
  client: ImapFlow,
  path: string,
  readOnly: boolean,
  run: () => Promise<T>,
) {
  const lock = await client.getMailboxLock(path, { readOnly });
  try {
    return await run();
  } finally {
    lock.release();
  }
}

function address(
  list: { name?: string; address?: string }[] | undefined,
): Address[] {
  return (list ?? []).map((a) => ({
    name: a.name?.trim() ?? "",
    address: a.address?.trim() ?? "",
  }));
}

function parsedAddress(
  value: AddressObject | AddressObject[] | undefined,
): Address[] {
  const groups = Array.isArray(value) ? value : value ? [value] : [];
  return groups.flatMap((g) =>
    address(g.value.map((v) => ({ name: v.name, address: v.address }))),
  );
}

function hasAttachment(node: MessageStructureObject | undefined): boolean {
  if (!node) return false;
  if (node.disposition === "attachment") return true;
  return (node.childNodes ?? []).some(hasAttachment);
}

function isoDate(value: Date | string | undefined) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toISOString()
    : new Date(0).toISOString();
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
    preview: "",
  };
}

type TextPart = {
  key: string;
  html: boolean;
  encoding: string;
  charset: string;
};

function textPart(
  node: MessageStructureObject | undefined,
  isRoot = true,
): TextPart | null {
  if (!node || node.disposition === "attachment") return null;
  const type = node.type?.toLowerCase() ?? "";
  if (type === "text/plain" || type === "text/html") {
    return {
      key: node.part ?? (isRoot ? "1" : ""),
      html: type === "text/html",
      encoding: node.encoding?.toLowerCase() ?? "7bit",
      charset: node.parameters?.charset?.toLowerCase() ?? "utf-8",
    };
  }
  const parts = (node.childNodes ?? [])
    .map((child) => textPart(child, false))
    .filter((p): p is TextPart => p !== null && p.key !== "");
  return parts.find((p) => !p.html) ?? parts[0] ?? null;
}

function decodePart(buffer: Buffer, part: TextPart, binary: boolean) {
  let bytes = buffer;
  if (!binary && part.encoding === "base64") {
    const clean = buffer.toString("latin1").replace(/[^A-Za-z0-9+/=]/g, "");
    bytes = Buffer.from(
      clean.slice(0, clean.length - (clean.length % 4)),
      "base64",
    );
  } else if (!binary && part.encoding === "quoted-printable")
    bytes = decodeQp(buffer.toString("latin1"));
  return iconv.encodingExists(part.charset)
    ? iconv.decode(bytes, part.charset)
    : bytes.toString("utf8");
}

const SIGN_OFF =
  /^(sent (from|with) .{2,60}|get outlook for .{2,20}|sent via .{2,40})\.?$/i;

function previewText(raw: string, html: boolean) {
  const text = html
    ? textFromHtml(raw.replace(/^[\s\S]*?<body[^>]*>/i, "")).replace(
        /<[^>]*$/,
        "",
      )
    : raw;
  const lines = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (
      /^-{2,}\s*(Original|Forwarded) message/i.test(trimmed) ||
      trimmed === "--" ||
      trimmed === "-- "
    )
      break;
    if (
      trimmed.startsWith(">") ||
      SIGN_OFF.test(trimmed.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1"))
    )
      continue;
    lines.push(trimmed);
  }
  return lines
    .join(" ")
    .replace(/\bOn [^]{6,200}?wrote:[^]*$/i, "")
    .replace(/\[([^\]]*)\]\((?:https?:|mailto:)[^)]*\)/g, "$1")
    .replace(/<(?:https?:|mailto:)[^>\s]*>/g, "")
    .replace(/\s+/g, " ")
    .replace(/[\u200b-\u200d\u2060\ufeff\u034f\u00ad]/g, "")
    .trim()
    .slice(0, 200);
}

async function addPreviews(
  client: ImapFlow,
  list: FetchMessageObject[],
  summaries: Summary[],
) {
  const groups = new Map<string, { part: TextPart; uids: number[] }[]>();
  const parts = new Map<number, TextPart>();
  for (const message of list) {
    const part = textPart(message.bodyStructure);
    if (!part) continue;
    parts.set(message.uid, part);
    const bucket = groups.get(part.key) ?? [];
    bucket.push({ part, uids: [message.uid] });
    groups.set(part.key, bucket);
  }
  const byUid = new Map(summaries.map((m) => [m.uid, m]));
  for (const [key, bucket] of groups) {
    const uids = bucket.flatMap((b) => b.uids);
    const found = await client.fetchAll(
      uids.join(","),
      { uid: true, bodyParts: [{ key, maxLength: PREVIEW_BYTES }] },
      { uid: true },
    );
    for (const message of found) {
      const part = parts.get(message.uid);
      const buffer = message.bodyParts?.values().next().value;
      const summary = byUid.get(message.uid);
      if (!part || !buffer || !summary) continue;
      try {
        summary.preview = previewText(
          decodePart(buffer, part, message.binaryParts?.size ? true : false),
          part.html,
        );
      } catch {}
    }
  }
}

type Page = { list: Summary[]; truncated: boolean };

const stamps = new Map<string, string>();
const pages: Map<string, { stamp: string; page: Page }> = ((
  globalThis as { __mailPages?: Map<string, { stamp: string; page: Page }> }
).__mailPages ??= new Map());

function forgetPages() {
  pages.clear();
}

async function listFolders(client: ImapFlow): Promise<Folder[]> {
  const found = await client.list({
    statusQuery: {
      messages: true,
      unseen: true,
      uidNext: true,
      uidValidity: true,
    },
  });
  for (const f of found) {
    if (f.status)
      stamps.set(
        f.path,
        `${f.status.messages}|${f.status.unseen}|${f.status.uidNext}|${f.status.uidValidity}`,
      );
  }
  const folders = found
    .filter((f) => !f.flags.has("\\Noselect"))
    .map((f) => {
      const role =
        f.path.toUpperCase() === "INBOX"
          ? "inbox"
          : (f.specialUse && ROLES[f.specialUse]) || null;
      return {
        path: f.path,
        name: role === "inbox" ? "Inbox" : role === "junk" ? "Spam" : f.name,
        role,
        total: f.status?.messages ?? 0,
        unread: f.status?.unseen ?? 0,
      } satisfies Folder;
    });
  const rank = (f: Folder) => (f.role ? ORDER.indexOf(f.role) : ORDER.length);
  return folders.sort(
    (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name),
  );
}

const PREVIEW_RULES = 2;

async function folderPage(
  client: ImapFlow,
  path: string,
  query: string,
  size: number,
): Promise<Page> {
  const key = `${path}|${query}|${size}`;
  const stamp = stamps.has(path) ? `${PREVIEW_RULES}|${stamps.get(path)}` : "";
  const cached = pages.get(key);
  if (stamp && cached?.stamp === stamp) return cached.page;
  const page = await inFolder(client, path, true, async () => {
    let uids: number[];
    if (query) {
      uids = ((await client.search(
        {
          or: [
            { from: query },
            { to: query },
            { subject: query },
            { body: query },
          ],
        },
        { uid: true },
      )) || []) as number[];
    } else {
      uids = ((await client.search({ all: true }, { uid: true })) ||
        []) as number[];
    }
    uids.sort((a, b) => a - b);
    const recent = uids.slice(-size);
    if (recent.length === 0) return { list: [], truncated: false };
    const list = await client.fetchAll(
      recent.join(","),
      {
        uid: true,
        envelope: true,
        flags: true,
        internalDate: true,
        bodyStructure: true,
      },
      { uid: true },
    );
    const summaries = list.map(summary);
    await addPreviews(client, list, summaries).catch((error) =>
      console.error(
        "Mail previews failed:",
        error instanceof Error ? error.message : error,
      ),
    );
    return {
      list: summaries.sort((a, b) => b.uid - a.uid),
      truncated: uids.length > recent.length,
    };
  });
  if (stamp) {
    pages.delete(key);
    pages.set(key, { stamp, page });
    while (pages.size > 40) pages.delete(pages.keys().next().value!);
  }
  return page;
}

export async function mailbox(
  path: string,
  query: string,
  limit = PAGE,
): Promise<{ folders: Folder[]; listing: Listing }> {
  const size = Math.min(
    Math.max(PAGE, Math.ceil(limit / PAGE) * PAGE),
    MAX_PAGE,
  );
  return withClient(async (client) => {
    const folders = await listFolders(client);
    const folder =
      folders.find((f) => f.path === path) ??
      folders.find((f) => f.role === "inbox") ??
      folders[0];
    const q = query.trim();
    const page = await folderPage(client, folder.path, q, size);
    return {
      folders,
      listing: {
        folder,
        messages: page.list,
        query,
        truncated: page.truncated,
        limit: size,
      },
    };
  });
}

export async function warmFolders(folders: Folder[]) {
  await withClient(async (client) => {
    for (const folder of folders) {
      if (folder.total > 0) await folderPage(client, folder.path, "", PAGE);
    }
  }).catch(() => {});
}

const parsedCache = new Map<
  string,
  { parsed: ParsedMail; flags: Set<string> }
>();

async function loadMessage(client: ImapFlow, path: string, uid: number) {
  const key = `${path}:${uid}`;
  const cached = parsedCache.get(key);
  if (cached) return cached;
  const found = await client.fetchOne(
    String(uid),
    { uid: true, source: true, flags: true },
    { uid: true },
  );
  if (!found || !found.source) throw new Error("Message not found");
  const value = {
    parsed: await simpleParser(found.source),
    flags: found.flags ?? new Set<string>(),
  };
  parsedCache.set(key, value);
  while (parsedCache.size > 20)
    parsedCache.delete(parsedCache.keys().next().value!);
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

const PLAIN_BACKGROUND =
  /^(?:white|#fff(?:fff)?|rgba?\(\s*255\s*,\s*255\s*,\s*255\s*(?:,\s*1(?:\.0+)?\s*)?\)|transparent|none|inherit|initial|unset)$/i;

export function darkable(html: string) {
  if (
    /background-image\s*:|<img[^>]+(?:width|height)\s*=\s*["']?\d{3}/i.test(
      html,
    )
  )
    return false;
  for (const match of html.matchAll(
    /background(?:-color)?\s*:\s*([^;"'}]+)|bgcolor\s*=\s*["']?([^"'\s>]+)/gi,
  )) {
    const value = (match[1] ?? match[2]).replace(/!important/i, "").trim();
    if (!PLAIN_BACKGROUND.test(value)) return false;
  }
  return true;
}

export async function openMessage(path: string, uid: number): Promise<Message> {
  return withClient((client) =>
    inFolder(client, path, false, async () => {
      const { parsed, flags } = await loadMessage(client, path, uid);
      if (!flags.has("\\Seen")) {
        await client.messageFlagsAdd(String(uid), ["\\Seen"], { uid: true });
        flags.add("\\Seen");
        forgetPages();
      }
      const html = typeof parsed.html === "string" ? parsed.html : "";
      const references = Array.isArray(parsed.references)
        ? parsed.references
        : parsed.references
          ? [parsed.references]
          : [];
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
        preview: "",
        messageId: parsed.messageId ?? null,
        references,
        text: parsed.text?.trim() || textFromHtml(html),
        html: html.length > 0,
        darkable: html.length > 0 && darkable(html),
        remoteImages: REMOTE.test(html),
        attachments: parsed.attachments.flatMap((a, index) =>
          a.related
            ? []
            : [
                {
                  index,
                  filename: a.filename || "attachment",
                  contentType: a.contentType,
                  size: a.size,
                },
              ],
        ),
      } satisfies Message;
    }),
  );
}

export async function messageBody(path: string, uid: number) {
  return withClient((client) =>
    inFolder(client, path, true, async () => {
      const { parsed } = await loadMessage(client, path, uid);
      return {
        html: typeof parsed.html === "string" ? parsed.html : null,
        text: parsed.text ?? "",
      };
    }),
  );
}

export async function attachment(path: string, uid: number, index: number) {
  return withClient((client) =>
    inFolder(client, path, true, async () => {
      const { parsed } = await loadMessage(client, path, uid);
      const found = parsed.attachments[index];
      if (!found) throw new Error("Attachment not found");
      return {
        filename: found.filename || "attachment",
        contentType: found.contentType,
        content: found.content,
      };
    }),
  );
}

export async function setSeen(path: string, uids: number[], seen: boolean) {
  forgetPages();
  await withClient((client) =>
    inFolder(client, path, false, async () => {
      const range = uids.join(",");
      if (seen) await client.messageFlagsAdd(range, ["\\Seen"], { uid: true });
      else await client.messageFlagsRemove(range, ["\\Seen"], { uid: true });
      for (const uid of uids)
        parsedCache
          .get(`${path}:${uid}`)
          ?.flags[seen ? "add" : "delete"]("\\Seen");
    }),
  );
}

export async function moveTo(
  path: string,
  uids: number[],
  role: "inbox" | "archive" | "junk" | "trash",
): Promise<Moved> {
  forgetPages();
  return withClient(async (client) => {
    const folders = await listFolders(client);
    const source = folders.find((f) => f.path === path);
    const target = folders.find((f) => f.role === role);
    const moved = await inFolder(
      client,
      path,
      false,
      async (): Promise<Moved> => {
        const range = uids.join(",");
        if (role === "trash" && (source?.role === "trash" || !target)) {
          await client.messageDelete(range, { uid: true });
          return null;
        }
        if (target && target.path !== path) {
          const result = await client.messageMove(range, target.path, {
            uid: true,
          });
          const map =
            result && typeof result === "object" ? result.uidMap : undefined;
          const next = map
            ? uids
                .map((uid) => map.get(uid))
                .filter((uid): uid is number => typeof uid === "number")
            : [];
          return next.length
            ? { from: path, to: target.path, uids: next }
            : null;
        }
        if (!target && role === "archive") throw new Error("No archive folder");
        if (!target && role === "junk") throw new Error("No spam folder");
        return null;
      },
    );
    for (const uid of uids) parsedCache.delete(`${path}:${uid}`);
    return moved;
  });
}

export async function emptyFolder(path: string): Promise<number> {
  forgetPages();
  return withClient(async (client) => {
    const folders = await listFolders(client);
    const source = folders.find((f) => f.path === path);
    if (!source || (source.role !== "trash" && source.role !== "junk"))
      throw new Error("Only Trash and Spam can be emptied");
    if (source.total === 0) return 0;
    await inFolder(client, path, false, async () => {
      await client.messageDelete("1:*");
    });
    for (const key of [...parsedCache.keys()])
      if (key.startsWith(`${path}:`)) parsedCache.delete(key);
    return source.total;
  });
}

export async function moveBack(from: string, uids: number[], to: string) {
  forgetPages();
  await withClient(async (client) => {
    const folders = await listFolders(client);
    if (!folders.some((f) => f.path === to))
      throw new Error("Folder not found");
    await inFolder(client, from, false, () =>
      client.messageMove(uids.join(","), to, { uid: true }),
    );
    for (const uid of uids) parsedCache.delete(`${from}:${uid}`);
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
  return list.every((entry) =>
    EMAIL.test(/<([^>]+)>\s*$/.exec(entry)?.[1] ?? entry),
  );
}

const QUOTE_STYLE =
  "margin:0 0 0 .8ex;border-left:2px solid #d0d4d8;padding-left:1ex;color:#5f6368";

function emailHtml(fragment: string) {
  if (!fragment.trim()) return undefined;
  const body = fragment.replace(
    /<blockquote>/gi,
    `<blockquote style="${QUOTE_STYLE}">`,
  );
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5">${body}</div></body></html>`;
}

function bodyOf(html: string) {
  const inner = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html;
  return inner.replace(
    /^\s*<div style="font-family:[^"]*">([\s\S]*)<\/div>\s*$/i,
    "$1",
  );
}

export async function send(draft: Draft) {
  forgetPages();
  const { user, password, name, smtp, smtpPort } = config();
  const to = recipients(draft.to);
  const cc = recipients(draft.cc);
  if (to.length === 0) throw new Error("Add someone to send to");
  if (!valid([...to, ...cc]))
    throw new Error("One of the addresses looks wrong");

  const mail = {
    from: name ? { name, address: user } : user,
    to,
    cc: cc.length ? cc : undefined,
    subject: draft.subject.trim(),
    text: draft.text,
    html: emailHtml(draft.html),
    inReplyTo: draft.inReplyTo ?? undefined,
    references: draft.references.length ? draft.references : undefined,
  };
  const raw = await new MailComposer(mail).compile().build();
  const transport = createTransport({
    host: smtp,
    port: smtpPort,
    secure: smtpPort === 465,
    requireTLS: smtpPort !== 465,
    auth: { user, pass: password },
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  });
  try {
    await transport.sendMail({
      envelope: {
        from: user,
        to: [...to, ...cc].map((r) => /<([^>]+)>\s*$/.exec(r)?.[1] ?? r),
      },
      raw,
    });
  } catch (error) {
    const code = (error as { code?: string }).code;
    console.error(
      `Mail send via ${smtp}:${smtpPort} failed:`,
      code ?? "",
      error instanceof Error ? error.message : error,
    );
    if (
      code === "ETIMEDOUT" ||
      code === "ESOCKET" ||
      code === "ECONNECTION" ||
      code === "ECONNREFUSED"
    ) {
      throw new Error(
        `Can’t reach the mail server to send (${smtp}:${smtpPort}). Nothing was sent.`,
      );
    }
    if (code === "EAUTH")
      throw new Error("The mail server refused the login. Nothing was sent.");
    throw error;
  }

  await withClient(async (client) => {
    const folders = await listFolders(client);
    const sent = folders.find((f) => f.role === "sent");
    if (sent) await client.append(sent.path, raw, ["\\Seen"]);
    if (draft.saved) await removeDraft(client, draft.saved);
    if (draft.answered) {
      const { folder, uid } = draft.answered;
      await inFolder(client, folder, false, () =>
        client.messageFlagsAdd(String(uid), ["\\Answered"], { uid: true }),
      );
    }
  }).catch((error) =>
    console.error(
      "Sent, but could not file it:",
      error instanceof Error ? error.message : error,
    ),
  );
}

const ANSWERED_HEADER = "X-I-Answered";

async function removeDraft(
  client: ImapFlow,
  saved: { folder: string; uid: number },
) {
  await inFolder(client, saved.folder, false, () =>
    client.messageDelete(String(saved.uid), { uid: true }),
  );
}

export async function saveDraft(
  draft: Draft,
): Promise<{ folder: string; uid: number }> {
  forgetPages();
  const { user, name } = config();
  const raw = await new MailComposer({
    from: name ? { name, address: user } : user,
    to: draft.to.trim() || undefined,
    cc: draft.cc.trim() || undefined,
    subject: draft.subject.trim(),
    text: draft.text,
    html: emailHtml(draft.html),
    inReplyTo: draft.inReplyTo ?? undefined,
    references: draft.references.length ? draft.references : undefined,
    headers: draft.answered
      ? {
          [ANSWERED_HEADER]: encodeURIComponent(JSON.stringify(draft.answered)),
        }
      : undefined,
  })
    .compile()
    .build();
  return withClient(async (client) => {
    const folders = await listFolders(client);
    const drafts = folders.find((f) => f.role === "drafts");
    if (!drafts) throw new Error("There is no Drafts folder");
    const appended = await client.append(drafts.path, raw, [
      "\\Draft",
      "\\Seen",
    ]);
    if (!appended || !appended.uid) throw new Error("Could not save the draft");
    if (draft.saved) await removeDraft(client, draft.saved).catch(() => {});
    return { folder: drafts.path, uid: appended.uid };
  });
}

export async function deleteDraft(saved: { folder: string; uid: number }) {
  forgetPages();
  await withClient((client) => removeDraft(client, saved));
}

function answeredFrom(parsed: ParsedMail): Draft["answered"] {
  const header = parsed.headers.get(ANSWERED_HEADER.toLowerCase());
  if (typeof header !== "string") return null;
  try {
    const value = JSON.parse(decodeURIComponent(header));
    return typeof value?.folder === "string" && Number.isInteger(value?.uid)
      ? { folder: value.folder, uid: value.uid }
      : null;
  } catch {
    return null;
  }
}

function addressText(value: AddressObject | AddressObject[] | undefined) {
  return parsedAddress(value)
    .map((a) => (a.name ? `${a.name} <${a.address}>` : a.address))
    .join(", ");
}

export async function openDraft(path: string, uid: number): Promise<Draft> {
  return withClient((client) =>
    inFolder(client, path, true, async () => {
      const { parsed } = await loadMessage(client, path, uid);
      const references = Array.isArray(parsed.references)
        ? parsed.references
        : parsed.references
          ? [parsed.references]
          : [];
      return {
        to: addressText(parsed.to),
        cc: addressText(parsed.cc),
        subject: parsed.subject?.trim() || "",
        text: (parsed.text ?? "").replace(/\n$/, ""),
        html: typeof parsed.html === "string" ? bodyOf(parsed.html) : "",
        inReplyTo: parsed.inReplyTo ?? null,
        references,
        answered: answeredFrom(parsed),
        saved: { folder: path, uid },
      };
    }),
  );
}

export type MailStatus = {
  address: string;
  folders: { name: string; role: Role | null; total: number; unread: number }[];
  unread: { from: string; subject: string; date: string }[];
};

export async function mailStatus(limit = 10): Promise<MailStatus | null> {
  const found = mailConfig();
  if (!found) return null;
  return withClient(async (client) => {
    const folders = await listFolders(client);
    const inboxFolder = folders.find((f) => f.role === "inbox");
    const unread = inboxFolder
      ? await inFolder(client, inboxFolder.path, true, async () => {
          const uids = (
            ((await client.search({ seen: false }, { uid: true })) ||
              []) as number[]
          )
            .sort((a, b) => a - b)
            .slice(-limit);
          if (uids.length === 0) return [];
          const list = await client.fetchAll(
            uids.join(","),
            { uid: true, envelope: true, internalDate: true },
            { uid: true },
          );
          return list
            .sort((a, b) => b.uid - a.uid)
            .map((m) => {
              const from = address(m.envelope?.from)[0];
              return {
                from: from
                  ? from.name
                    ? `${from.name} <${from.address}>`
                    : from.address
                  : "Unknown sender",
                subject: m.envelope?.subject?.trim() || "(no subject)",
                date: isoDate(m.internalDate ?? m.envelope?.date),
              };
            });
        })
      : [];
    return {
      address: found.user,
      folders: folders.map(({ name, role, total, unread }) => ({
        name,
        role,
        total,
        unread,
      })),
      unread,
    };
  });
}

export async function inbox(): Promise<Inbox | null> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 600 });
  cacheTag(MAIL_TAG);

  const found = mailConfig();
  if (!found) return null;
  try {
    const status = await withClient((client) =>
      client.status("INBOX", { unseen: true }),
    );
    return { address: found.user, unread: status ? (status.unseen ?? 0) : 0 };
  } catch (error) {
    console.warn("Mail check failed:", failure(error));
    return null;
  }
}

const FRESH_MS = 6 * 60 * 60 * 1000;

export async function recentUnread(): Promise<
  { uid: number; from: string; subject: string }[]
> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 600 });
  cacheTag(MAIL_TAG);

  if (!mailConfig()) return [];
  const sinceMs = Date.now() - FRESH_MS;
  try {
    return await withClient((client) =>
      inFolder(client, "INBOX", true, async () => {
        const uids = ((await client.search(
          { seen: false, since: new Date(sinceMs) },
          { uid: true },
        )) || []) as number[];
        const recent = uids.sort((a, b) => a - b).slice(-5);
        if (recent.length === 0) return [];
        const list = await client.fetchAll(
          recent.join(","),
          { uid: true, envelope: true, internalDate: true },
          { uid: true },
        );
        return list
          .filter(
            (m) =>
              m.internalDate && new Date(m.internalDate).getTime() >= sinceMs,
          )
          .map((m) => {
            const from = address(m.envelope?.from)[0];
            return {
              uid: m.uid,
              from: from?.name || from?.address || "Unknown sender",
              subject: m.envelope?.subject?.trim() || "(no subject)",
            };
          });
      }),
    );
  } catch (error) {
    console.warn("Mail check failed:", failure(error));
    return [];
  }
}

export function inboxWithin(ms: number): Promise<Inbox | null> {
  return Promise.race([
    inbox().catch(() => null),
    new Promise<null>((done) => setTimeout(() => done(null), ms)),
  ]);
}

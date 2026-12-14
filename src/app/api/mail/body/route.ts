import { getAuthedFromCookie } from "@/lib/auth-server";
import { darkable, messageBody } from "@/lib/mail";

function escape(text: string) {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function linkify(escaped: string) {
  return escaped.replace(/\bhttps?:\/\/[^\s<>&]+(?:&amp;[^\s<>&]+)*/g, (url) => `<a href="${url}">${url}</a>`);
}

const QUOTE_TEXT =
  /^(?:On [^\n]{6,}(?:\n[^\n]{0,160})?wrote:[ \t]*$|-{2,}\s*(?:Original|Forwarded) message|>|-- $|(?:Sent (?:from|with) .{2,60}|Get Outlook for .{2,30}|Sent via .{2,40})\.?[ \t]*$)/im;
const QUOTE_HTML =
  /<(?:div[^>]*class="[^"]*(?:gmail_quote|gmail_signature|protonmail_quote|protonmail_signature_block|moz-cite-prefix|moz-signature|yahoo_quoted)[^"]*"|div[^>]*id="(?:appendonsend|divRplyFwdMsg|Signature|AppleMailSignature|ms-outlook-mobile-signature)"|blockquote[^>]*type="cite")/i;
const BLANK = String.raw`(?:<(?:div|p)\b[^>]*>(?:<br\s*\/?>|&nbsp;|\s)*<\/(?:div|p)>|<br\s*\/?>)`;
const BLANK_RUN = new RegExp(`${BLANK}(?:\\s*${BLANK})+`, "gi");
const BLANK_LAST = new RegExp(`${BLANK}$`, "i");

function trimBlank(html: string) {
  let rest = html.trimEnd();
  for (let found = rest.match(BLANK_LAST); found; found = rest.match(BLANK_LAST)) rest = rest.slice(0, found.index).trimEnd();
  return rest;
}

function fold(main: string, rest: string) {
  return `${main}<details class="fold"><summary title="Show more" aria-label="Show signature and quoted text">•••</summary>${rest}</details>`;
}

function foldText(text: string) {
  const at = text.search(QUOTE_TEXT);
  const show = (part: string) => linkify(escape(part)).replace(/^(&#62;.*)$/gm, '<span class="q">$1</span>');
  const tidy = (part: string) => part.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trimEnd();
  if (at <= 0 || !text.slice(0, at).trim()) return show(tidy(text));
  return fold(show(tidy(text.slice(0, at))), show(`\n${text.slice(at)}`));
}

function foldHtml(html: string) {
  const tidy = (part: string) => part.replace(BLANK_RUN, (run) => run.match(new RegExp(BLANK, "i"))?.[0] ?? "");
  const at = html.search(QUOTE_HTML);
  if (at <= 0) return tidy(html);
  const before = html.slice(0, at);
  const words = before.replace(/^[\s\S]*?<body[^>]*>/i, "").replace(/<(style|script)[\s\S]*?<\/\1>/gi, "").replace(/<[^>]+>/g, "").replace(/&nbsp;|\s/g, "");
  return words ? fold(trimBlank(tidy(before)), html.slice(at)) : tidy(html);
}

function page(body: string, { dark, plain, bare = plain }: { dark: boolean; plain: boolean; bare?: boolean }) {
  const fg = dark ? "#e8eaed" : "#14161a";
  const link = dark ? "#7cb4ff" : "#0b5fd6";
  const quote = dark ? "#9aa0a6" : "#5f6368";
  const base = plain
    ? `html{color-scheme:${dark ? "dark" : "light"}}body{margin:0;padding:12px 16px 20px;background:transparent;color:${fg};font:15px/1.6 -apple-system,BlinkMacSystemFont,"Untitled Sans",sans-serif;white-space:pre-wrap;overflow-wrap:anywhere}a{color:${link}}blockquote,.q{color:${quote}}`
    : dark
      ? `html{color-scheme:dark!important;color:${fg}!important;background:transparent!important}body{margin:0;padding:12px 16px 20px;font:15px/1.6 -apple-system,BlinkMacSystemFont,sans-serif;overflow-wrap:anywhere}body,body *{color:inherit!important;background-color:transparent!important;border-color:rgb(255 255 255/0.14)!important}a,a *{color:${link}!important}blockquote,blockquote *{color:${quote}!important}img{max-width:100%;height:auto}table{max-width:100%}`
      : `html{color-scheme:light}body{margin:0;padding:12px 16px 20px;background:${bare ? "transparent" : "#fff"};color:#14161a;font:15px/1.5 -apple-system,BlinkMacSystemFont,sans-serif;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><base target="_blank"><meta name="referrer" content="no-referrer"><style>${base}details.fold summary{list-style:none;display:inline-flex;align-items:center;height:18px;margin:10px 0 2px;padding:0 9px;border-radius:9px;background:${dark ? "rgb(255 255 255/0.1)" : "rgb(0 0 0/0.07)"}!important;color:${quote}!important;font-size:9px;letter-spacing:2px;cursor:pointer;white-space:normal}details.fold summary::-webkit-details-marker{display:none}details.fold summary:hover{background:${dark ? "rgb(255 255 255/0.16)" : "rgb(0 0 0/0.11)"}!important}details.fold[open] summary{margin-bottom:10px}@media (max-width:640px){body{padding:12px 16px 20px}}</style></head><body>${body}</body></html>`;
}

export async function GET(request: Request) {
  if (!(await getAuthedFromCookie())) return new Response("Unauthorized", { status: 401 });
  const url = new URL(request.url);
  const folder = url.searchParams.get("folder") ?? "";
  const uid = Number(url.searchParams.get("uid"));
  if (!folder || !Number.isInteger(uid) || uid <= 0) return new Response("Bad request", { status: 400 });
  const images = url.searchParams.get("images") === "1";
  const dark = url.searchParams.get("dark") === "1";

  let found: Awaited<ReturnType<typeof messageBody>>;
  try {
    found = await messageBody(folder, uid);
  } catch {
    return new Response("Not found", { status: 404 });
  }

  const html = found.html
    ? page(foldHtml(found.html), { dark: dark && darkable(found.html), plain: false, bare: darkable(found.html) })
    : page(foldText(found.text.trimEnd()), { dark, plain: true });

  const csp = [
    "default-src 'none'",
    `img-src data: cid:${images ? " https: http:" : ""}`,
    "style-src 'unsafe-inline'",
    "font-src data:",
    "frame-ancestors 'self'",
    "form-action 'none'",
    "base-uri 'none'",
    "script-src 'none'",
    "sandbox allow-same-origin allow-popups allow-popups-to-escape-sandbox",
  ].join("; ");

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": csp,
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "SAMEORIGIN",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "private, no-store",
    },
  });
}

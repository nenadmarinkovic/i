import { darkable, messageBody } from "@/lib/mail";

function escape(text: string) {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function linkify(escaped: string) {
  return escaped.replace(/\bhttps?:\/\/[^\s<>&]+(?:&amp;[^\s<>&]+)*/g, (url) => `<a href="${url}">${url}</a>`);
}

function page(body: string, { dark, plain }: { dark: boolean; plain: boolean }) {
  const fg = dark ? "#e8eaed" : "#14161a";
  const link = dark ? "#7cb4ff" : "#0b5fd6";
  const quote = dark ? "#9aa0a6" : "#5f6368";
  const base = plain
    ? `html{color-scheme:${dark ? "dark" : "light"}}body{margin:0;padding:20px 32px 32px;background:transparent;color:${fg};font:15px/1.6 -apple-system,BlinkMacSystemFont,"Untitled Sans",sans-serif;white-space:pre-wrap;overflow-wrap:anywhere}a{color:${link}}blockquote,.q{color:${quote}}`
    : dark
      ? `html{color-scheme:dark!important;color:${fg}!important;background:transparent!important}body{margin:0;padding:20px 32px 32px;font:15px/1.6 -apple-system,BlinkMacSystemFont,sans-serif;overflow-wrap:anywhere}body,body *{color:inherit!important;background-color:transparent!important;border-color:rgb(255 255 255/0.14)!important}a,a *{color:${link}!important}blockquote,blockquote *{color:${quote}!important}img{max-width:100%;height:auto}table{max-width:100%}`
      : `html{color-scheme:light}body{margin:0;padding:20px 32px 32px;background:#fff;color:#14161a;font:15px/1.5 -apple-system,BlinkMacSystemFont,sans-serif;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><base target="_blank"><meta name="referrer" content="no-referrer"><style>${base}@media (max-width:640px){body{padding:16px 24px 24px}}</style></head><body>${body}</body></html>`;
}

export async function GET(request: Request) {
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
    ? page(found.html, { dark: dark && darkable(found.html), plain: false })
    : page(
        linkify(escape(found.text.trimEnd())).replace(/^(&#62;.*)$/gm, '<span class="q">$1</span>'),
        { dark, plain: true },
      );

  const csp = [
    "default-src 'none'",
    `img-src data: cid:${images ? " https: http:" : ""}`,
    "style-src 'unsafe-inline'",
    "font-src data:",
    "frame-ancestors 'self'",
    "form-action 'none'",
    "base-uri 'none'",
    "sandbox allow-popups allow-popups-to-escape-sandbox",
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

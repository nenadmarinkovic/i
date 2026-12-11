import { NextResponse } from "next/server";

import { createSession } from "@/lib/auth";
import { verifyPassword } from "@/lib/auth-password";
import { clientIp, loginFailures } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const ip = clientIp(request.headers);

  const rate = loginFailures.check(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rate.retryAfterMs / 1000)) } },
    );
  }

  let password = "";
  try {
    const body = await request.json();
    password = String(body?.password ?? "");
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  if (!password) {
    return NextResponse.json({ error: "Password required" }, { status: 400 });
  }

  if (!verifyPassword(password)) {
    loginFailures.hit(ip);
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }

  const cookie = createSession();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(cookie.name, cookie.value, cookie.options);
  return res;
}

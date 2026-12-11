import { NextResponse, type NextRequest } from "next/server";

import { endSession, SESSION_COOKIE_NAME } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const everywhere = request.nextUrl.searchParams.get("everywhere") === "1";
  const cookie = endSession(request.cookies.get(SESSION_COOKIE_NAME)?.value, everywhere);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(cookie.name, cookie.value, cookie.options);
  return res;
}

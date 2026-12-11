import { NextResponse, type NextRequest } from "next/server";

import { readSession, refreshSession, SESSION_COOKIE_NAME } from "@/lib/auth";
import { isSameOriginRequest } from "@/lib/same-origin";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export async function proxy(request: NextRequest) {
  const cookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = readSession(cookie);

  if (request.nextUrl.pathname === "/login") {
    return session ? NextResponse.redirect(new URL("/", request.url)) : NextResponse.next();
  }

  if (!session) {
    if (request.nextUrl.pathname.startsWith("/api/")) {
      return new NextResponse("Unauthorized", { status: 401 });
    }
    const loginUrl = new URL("/login", request.url);
    const from = `${request.nextUrl.pathname}${request.nextUrl.search}`;
    if (from !== "/") loginUrl.searchParams.set("from", from);
    return NextResponse.redirect(loginUrl);
  }

  if (!SAFE_METHODS.has(request.method) && !isSameOriginRequest(request.headers)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const response = NextResponse.next();

  if (session.stale && cookie) {
    const fresh = refreshSession(session, cookie);
    response.cookies.set(fresh.name, fresh.value, fresh.options);
  }

  return response;
}

export const config = {
  matcher: [
    "/login",
    "/((?!login|api/login|api/focus|api/scroll|api/mac|api/v1/|_next/|favicon|apple-touch-icon|web-app-manifest|site\\.webmanifest).*)",
  ],
};

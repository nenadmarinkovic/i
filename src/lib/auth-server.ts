import "server-only";

import { cookies } from "next/headers";

import { isValidSessionCookie, SESSION_COOKIE_NAME } from "./auth";

export async function getAuthedFromCookie(): Promise<boolean> {
  const store = await cookies();
  return isValidSessionCookie(store.get(SESSION_COOKIE_NAME)?.value);
}

export async function requireAuth(): Promise<void> {
  if (!(await getAuthedFromCookie())) throw new Error("Unauthorized");
}

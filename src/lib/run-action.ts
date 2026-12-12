"use client";

export const NOTICE_EVENT = "i:notice";

export type NoticeAction = { label: string; run: () => void };

export function notify(message: string, action?: NoticeAction) {
  window.dispatchEvent(new CustomEvent(NOTICE_EVENT, { detail: action ? { message, action } : message }));
}

export async function signedOut(error: unknown) {
  if (error instanceof Error && error.message === "Unauthorized") return true;
  try {
    const response = await fetch(window.location.href, {
      method: "HEAD",
      redirect: "manual",
      cache: "no-store",
    });
    return response.type === "opaqueredirect" || response.status === 401;
  } catch {
    return false;
  }
}

export function toLogin() {
  const from = `${window.location.pathname}${window.location.search}`;
  window.location.assign(
    from === "/" ? "/login" : `/login?from=${encodeURIComponent(from)}`,
  );
}

export async function reportActionError(error: unknown) {
  console.error(error);
  if (await signedOut(error)) {
    toLogin();
    return;
  }
  notify(
    navigator.onLine
      ? "That didn’t save. Try again."
      : "You’re offline. That didn’t save.",
  );
}

export async function runAction<T>(
  action: () => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false }> {
  try {
    return { ok: true, value: await action() };
  } catch (error) {
    await reportActionError(error);
    return { ok: false };
  }
}

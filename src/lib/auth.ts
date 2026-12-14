import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

import { db } from "@/lib/db";

const COOKIE_NAME = "i_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 180;
const REFRESH_AFTER_MS = 1000 * 60 * 60 * 24;

type CookieOptions = {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: "/";
  maxAge: number;
};

function getSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET env var must be set to a string of at least 32 chars");
  }
  return secret;
}

function sign(value: string) {
  return createHmac("sha256", getSecret()).update(value).digest("hex");
}

function options(maxAge: number): CookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  };
}

const insert = db.prepare("INSERT INTO sessions (id, created_at, seen_at) VALUES (?, ?, ?)");
const read = db.prepare("SELECT seen_at AS seenAt FROM sessions WHERE id = ?");
const touch = db.prepare("UPDATE sessions SET seen_at = ? WHERE id = ?");
const remove = db.prepare("DELETE FROM sessions WHERE id = ?");
const removeAll = db.prepare("DELETE FROM sessions");
const expire = db.prepare("DELETE FROM sessions WHERE seen_at < ?");

function sessionId(value: string | undefined): string | null {
  if (!value) return null;
  const idx = value.indexOf(".");
  if (idx === -1) return null;
  const id = value.slice(0, idx);
  const given = Buffer.from(value.slice(idx + 1));
  const expected = Buffer.from(sign(id));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return id;
}

export type Session = { id: string; stale: boolean };

export function readSession(value: string | undefined): Session | null {
  const id = sessionId(value);
  if (!id) return null;
  const row = read.get(id) as { seenAt: string } | undefined;
  if (!row) return null;
  const age = Date.now() - Date.parse(row.seenAt);
  if (!(age < SESSION_TTL_SECONDS * 1000)) {
    remove.run(id);
    return null;
  }
  return { id, stale: age > REFRESH_AFTER_MS };
}

export function isValidSessionCookie(value: string | undefined): boolean {
  return readSession(value) !== null;
}

export function createSession() {
  const now = new Date();
  expire.run(new Date(now.getTime() - SESSION_TTL_SECONDS * 1000).toISOString());
  const id = randomUUID();
  insert.run(id, now.toISOString(), now.toISOString());
  return { name: COOKIE_NAME, value: `${id}.${sign(id)}`, options: options(SESSION_TTL_SECONDS) };
}

export function refreshSession(session: Session, value: string) {
  const now = Date.now();
  touch.run(new Date(now).toISOString(), session.id);
  expire.run(new Date(now - SESSION_TTL_SECONDS * 1000).toISOString());
  return { name: COOKIE_NAME, value, options: options(SESSION_TTL_SECONDS) };
}

export function endSession(value: string | undefined, everywhere = false) {
  if (everywhere) removeAll.run();
  else {
    const id = sessionId(value);
    if (id) remove.run(id);
  }
  return { name: COOKIE_NAME, value: "", options: options(0) };
}

export const SESSION_COOKIE_NAME = COOKIE_NAME;

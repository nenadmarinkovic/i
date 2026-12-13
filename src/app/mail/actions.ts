"use server";

import { refresh, updateTag } from "next/cache";

import { requireAuth } from "@/lib/auth-server";
import * as mail from "@/lib/mail";

function folder(value: unknown) {
  if (typeof value !== "string" || value.length === 0 || value.length > 200) throw new Error("Invalid folder");
  return value;
}

function uids(value: unknown) {
  const list = Array.isArray(value) ? value : [value];
  if (list.length === 0 || list.length > 200 || !list.every((n) => Number.isInteger(n) && n > 0)) throw new Error("Invalid message");
  return list as number[];
}

function text(value: unknown, max: number) {
  return typeof value === "string" ? value.slice(0, max) : "";
}

export async function openMessage(path: string, uid: number) {
  await requireAuth();
  const message = await mail.openMessage(folder(path), uids(uid)[0]);
  updateTag(mail.MAIL_TAG);
  return message;
}

export async function markSeen(path: string, uid: number | number[], seen: boolean) {
  await requireAuth();
  await mail.setSeen(folder(path), uids(uid), Boolean(seen));
  updateTag(mail.MAIL_TAG);
}

export async function moveMessage(path: string, uid: number | number[], role: "inbox" | "archive" | "junk" | "trash") {
  await requireAuth();
  if (!["inbox", "archive", "junk", "trash"].includes(role)) throw new Error("Invalid folder");
  const moved = await mail.moveTo(folder(path), uids(uid), role);
  updateTag(mail.MAIL_TAG);
  return moved;
}

export async function emptyFolder(path: string) {
  await requireAuth();
  const count = await mail.emptyFolder(folder(path));
  updateTag(mail.MAIL_TAG);
  return count;
}

export async function undoMove(from: string, uid: number[], to: string) {
  await requireAuth();
  await mail.moveBack(folder(from), uids(uid), folder(to));
  updateTag(mail.MAIL_TAG);
}

function draftInput(draft: mail.Draft): mail.Draft {
  const place = (value: unknown) =>
    value && typeof value === "object" && "folder" in value && "uid" in value
      ? { folder: folder((value as { folder: unknown }).folder), uid: uids((value as { uid: unknown }).uid)[0] }
      : null;
  return {
    to: text(draft.to, 2000),
    cc: text(draft.cc, 2000),
    subject: text(draft.subject, 500),
    text: text(draft.text, 200_000),
    html: text(draft.html, 400_000),
    inReplyTo: draft.inReplyTo ? text(draft.inReplyTo, 1000) : null,
    references: Array.isArray(draft.references) ? draft.references.slice(-30).map((r) => text(r, 1000)) : [],
    answered: place(draft.answered),
    saved: place(draft.saved),
  };
}

export async function sendMail(draft: mail.Draft): Promise<{ error: string } | null> {
  await requireAuth();
  try {
    await mail.send(draftInput(draft));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not send" };
  }
  updateTag(mail.MAIL_TAG);
  refresh();
  return null;
}

export async function saveDraft(draft: mail.Draft): Promise<{ saved: { folder: string; uid: number } } | { error: string }> {
  await requireAuth();
  try {
    const saved = await mail.saveDraft(draftInput(draft));
    updateTag(mail.MAIL_TAG);
    return { saved };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save the draft" };
  }
}

export async function deleteDraft(saved: { folder: string; uid: number }) {
  await requireAuth();
  await mail.deleteDraft({ folder: folder(saved?.folder), uid: uids(saved?.uid)[0] });
  updateTag(mail.MAIL_TAG);
}

export async function openDraft(path: string, uid: number) {
  await requireAuth();
  return mail.openDraft(folder(path), uids(uid)[0]);
}

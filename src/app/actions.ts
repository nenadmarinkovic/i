"use server";

import { refresh, updateTag } from "next/cache";

import { requireAuth } from "@/lib/auth-server";
import { DAY, FOCUS_LENGTHS, TIME, UUID } from "@/lib/checks";
import { queueCommand } from "@/lib/commands";
import { cleanCategory, cleanUrl } from "@/lib/bookmark-parse";
import { forgetDokploySnapshot } from "@/lib/dokploy";
import * as bookmarks from "@/lib/bookmarks";
import * as notes from "@/lib/notes";
import * as tasks from "@/lib/tasks";
import { isPriority, type Priority } from "@/lib/priority";
import { isNoteColor } from "@/lib/note-colors";
import { cleanProject } from "@/lib/project";
import { REPEATS, type Repeat } from "@/lib/when";
import { USAGE_TAG } from "@/lib/usage";


function id(value: unknown) {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error("Invalid id");
  return value;
}

function optionalDay(value: unknown) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || !DAY.test(value)) throw new Error("Invalid day");
  return value;
}

function clock(value: unknown) {
  return typeof value === "string" && TIME.test(value) ? value : null;
}

function cycle(value: unknown) {
  return REPEATS.includes(value as Repeat) ? (value as Repeat) : null;
}

function level(value: unknown): Priority {
  return isPriority(value) ? value : 0;
}

function text(value: unknown, max: number) {
  const trimmed = typeof value === "string" ? value.trim().slice(0, max) : "";
  return trimmed || null;
}

function due(day: unknown, time: unknown, repeat: unknown) {
  const date = optionalDay(day);
  return { day: date, time: date ? clock(time) : null, repeat: date ? cycle(repeat) : null };
}

export async function addTask(
  taskId: string,
  value: string,
  day: string | null = null,
  time: string | null = null,
  repeat: Repeat | null = null,
  priority: Priority = 0,
  project: string | null = null,
) {
  await requireAuth();
  const body = text(value, 300);
  if (!body) return;
  const when = due(day, time, repeat);
  tasks.addTask(id(taskId), body, when.day, when.time, when.repeat, level(priority), cleanProject(project));
  refresh();
}

export async function updateTask(
  taskId: string,
  day: string | null,
  time: string | null,
  repeat: Repeat | null,
  priority: Priority,
  project: string | null,
) {
  await requireAuth();
  const when = due(day, time, repeat);
  tasks.updateTask(id(taskId), when.day, when.time, when.repeat, level(priority), cleanProject(project));
  refresh();
}

export async function setTaskDone(taskId: string, done: boolean) {
  await requireAuth();
  tasks.setTaskDone(id(taskId), done === true);
  refresh();
}

export async function deleteTask(taskId: string) {
  await requireAuth();
  tasks.deleteTask(id(taskId));
  refresh();
}

export async function deleteTasks(taskIds: unknown) {
  await requireAuth();
  const list = ids(taskIds);
  if (list.length === 0) return;
  tasks.deleteTasks(list);
  refresh();
}

function ids(value: unknown) {
  if (!Array.isArray(value) || value.length > 5000) throw new Error("Invalid ids");
  return [...new Set(value.map(id))];
}

export async function reorderTasks(taskIds: unknown) {
  await requireAuth();
  tasks.reorderTasks(ids(taskIds));
  refresh();
}

export async function moveTask(taskId: string, project: string | null, taskIds: unknown) {
  await requireAuth();
  tasks.moveTask(id(taskId), cleanProject(project), ids(taskIds));
  refresh();
}

export async function reorderNotes(noteIds: unknown) {
  await requireAuth();
  notes.reorderNotes(ids(noteIds));
}

export async function renameTask(taskId: string, value: string) {
  await requireAuth();
  const body = text(value, 300);
  if (!body) return;
  tasks.renameTask(id(taskId), body);
  refresh();
}

export async function saveNote(noteId: string, value: string, color: string | null = null) {
  await requireAuth();
  const body = typeof value === "string" ? value.slice(0, 20_000) : "";
  notes.saveNote(id(noteId), body, isNoteColor(color) ? color : null);
}

export async function searchableNotes() {
  await requireAuth();
  return notes.notes().map((note) => ({ id: note.id, body: note.body.slice(0, 5000) }));
}

export async function setNoteColor(noteId: string, color: string) {
  await requireAuth();
  if (!isNoteColor(color)) throw new Error("Invalid color");
  notes.setNoteColor(id(noteId), color);
}

export async function deleteNote(noteId: string) {
  await requireAuth();
  notes.deleteNote(id(noteId));
  refresh();
}

function bookmarkFields(title: unknown, url: unknown, category: unknown) {
  const href = cleanUrl(url);
  if (!href) throw new Error("Invalid bookmark");
  const name = typeof title === "string" ? title.replace(/\s+/g, " ").trim().slice(0, 200) : "";
  return { title: name || new URL(href).hostname.replace(/^www\./, ""), url: href, category: cleanCategory(category) };
}

export async function addBookmark(title: string, url: string, category: string | null) {
  await requireAuth();
  const bookmark = bookmarkFields(title, url, category);
  bookmarks.addBookmark(bookmark.title, bookmark.url, bookmark.category);
  refresh();
}

export async function updateBookmark(bookmarkId: string, title: string, url: string, category: string | null) {
  await requireAuth();
  const bookmark = bookmarkFields(title, url, category);
  bookmarks.updateBookmark(id(bookmarkId), bookmark.title, bookmark.url, bookmark.category);
  refresh();
}

export async function deleteBookmark(bookmarkId: string) {
  await requireAuth();
  bookmarks.deleteBookmark(id(bookmarkId));
  refresh();
}

export async function searchableBookmarks() {
  await requireAuth();
  return bookmarks.bookmarks().map(({ title, url, category }) => ({ title, url, category }));
}

export async function startFocus(minutes: number) {
  await requireAuth();
  if (!(FOCUS_LENGTHS as readonly number[]).includes(minutes)) throw new Error("Invalid length");
  queueCommand("start", minutes);
  refresh();
}

export async function stopFocus() {
  await requireAuth();
  queueCommand("stop");
  refresh();
}

export async function refreshOps() {
  await requireAuth();
  forgetDokploySnapshot();
  refresh();
}

export async function refreshUsage() {
  await requireAuth();
  updateTag(USAGE_TAG);
}

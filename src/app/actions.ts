"use server";

import { refresh } from "next/cache";

import { requireAuth } from "@/lib/auth-server";
import { DAY, FOCUS_LENGTHS, TIME, UUID } from "@/lib/checks";
import { queueCommand } from "@/lib/commands";
import { FOCUS_GOALS, SCROLL_BUDGETS } from "@/lib/goal-options";
import { setGoal } from "@/lib/goals";
import * as notes from "@/lib/notes";
import * as tasks from "@/lib/tasks";
import { isPriority, type Priority } from "@/lib/priority";
import { isNoteColor } from "@/lib/note-colors";
import { cleanProject } from "@/lib/project";
import { REPEATS, type Repeat } from "@/lib/when";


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

export async function setGoals(focus: number | null, scroll: number | null) {
  await requireAuth();
  setGoal("focus_goal", typeof focus === "number" && FOCUS_GOALS.includes(focus) ? focus : null);
  setGoal("scroll_budget", typeof scroll === "number" && SCROLL_BUDGETS.includes(scroll) ? scroll : null);
  refresh();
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

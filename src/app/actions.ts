"use server";

import { refresh } from "next/cache";

import { requireAuth } from "@/lib/auth-server";
import { queueCommand } from "@/lib/commands";
import { FOCUS_GOALS, SCROLL_BUDGETS } from "@/lib/goal-options";
import { setGoal } from "@/lib/goals";
import * as reminders from "@/lib/reminders";
import * as todos from "@/lib/todos";
import { isPriority, type Priority } from "@/lib/priority";
import { REPEATS, type Repeat } from "@/lib/when";

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function id(value: unknown) {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error("Invalid id");
  return value;
}

function requiredDay(value: unknown) {
  if (typeof value !== "string" || !DAY.test(value)) throw new Error("Invalid day");
  return value;
}

function optionalDay(value: unknown) {
  return value === null || value === undefined ? null : requiredDay(value);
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

export async function addTodo(todoId: string, value: string, day: string | null = null, priority: Priority = 0) {
  await requireAuth();
  const body = text(value, 300);
  if (!body) return;
  todos.addTodo(id(todoId), body, optionalDay(day), level(priority));
  refresh();
}

export async function updateTodo(todoId: string, day: string | null, priority: Priority) {
  await requireAuth();
  todos.updateTodo(id(todoId), optionalDay(day), level(priority));
  refresh();
}

export async function setTodoDone(todoId: string, done: boolean) {
  await requireAuth();
  todos.setTodoDone(id(todoId), done === true);
  refresh();
}

export async function deleteTodo(todoId: string) {
  await requireAuth();
  todos.deleteTodo(id(todoId));
  refresh();
}

export async function addReminder(
  reminderId: string,
  value: string,
  day: string,
  time: string | null,
  repeat: Repeat | null = null,
  priority: Priority = 0,
) {
  await requireAuth();
  const body = text(value, 300);
  if (!body) return;
  reminders.addReminder(id(reminderId), body, requiredDay(day), clock(time), cycle(repeat), level(priority));
  refresh();
}

export async function updateReminder(reminderId: string, day: string, time: string | null, repeat: Repeat | null, priority: Priority) {
  await requireAuth();
  reminders.updateReminder(id(reminderId), requiredDay(day), clock(time), cycle(repeat), level(priority));
  refresh();
}

export async function setReminderDone(reminderId: string, done: boolean) {
  await requireAuth();
  reminders.setReminderDone(id(reminderId), done === true);
  refresh();
}

export async function deleteReminder(reminderId: string) {
  await requireAuth();
  reminders.deleteReminder(id(reminderId));
  refresh();
}

export async function renameTodo(todoId: string, value: string) {
  await requireAuth();
  const body = text(value, 300);
  if (!body) return;
  todos.renameTodo(id(todoId), body);
  refresh();
}

export async function renameReminder(reminderId: string, value: string) {
  await requireAuth();
  const body = text(value, 300);
  if (!body) return;
  reminders.renameReminder(id(reminderId), body);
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
  if (![25, 50, 120].includes(minutes)) throw new Error("Invalid length");
  queueCommand("start", minutes);
  refresh();
}

export async function stopFocus() {
  await requireAuth();
  queueCommand("stop");
  refresh();
}

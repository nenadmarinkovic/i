"use server";

import { refresh } from "next/cache";

import { requireAuth } from "@/lib/auth-server";
import * as reminders from "@/lib/reminders";
import * as todos from "@/lib/todos";

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function id(value: unknown) {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error("Invalid id");
  return value;
}

function text(value: unknown, max: number) {
  const trimmed = typeof value === "string" ? value.trim().slice(0, max) : "";
  return trimmed || null;
}

export async function addTodo(todoId: string, value: string) {
  await requireAuth();
  const body = text(value, 300);
  if (!body) return;
  todos.addTodo(id(todoId), body);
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

export async function addReminder(reminderId: string, value: string, day: string, time: string | null) {
  await requireAuth();
  const body = text(value, 300);
  if (!body) return;
  if (typeof day !== "string" || !DAY.test(day)) throw new Error("Invalid day");
  reminders.addReminder(id(reminderId), body, day, typeof time === "string" && TIME.test(time) ? time : null);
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

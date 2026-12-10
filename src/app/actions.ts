"use server";

import { refresh } from "next/cache";

import { requireAuth } from "@/lib/auth-server";
import { localDay } from "@/lib/dates";
import { deletePerson, markContacted, savePerson, type PersonInput } from "@/lib/people";
import * as todos from "@/lib/todos";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_DAY = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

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

export async function savePersonAction(personId: string, input: PersonInput) {
  await requireAuth();
  const name = text(input.name, 100);
  if (!name) throw new Error("Name is required");
  const everyDays = Number.isInteger(input.everyDays) && input.everyDays! > 0 && input.everyDays! <= 3660 ? input.everyDays : null;
  const lastContact = typeof input.lastContact === "string" && DAY.test(input.lastContact) ? input.lastContact : null;
  const birthday = typeof input.birthday === "string" && MONTH_DAY.test(input.birthday) ? input.birthday : null;

  savePerson(id(personId), { name, followUp: text(input.followUp, 300), everyDays, lastContact, birthday });
  refresh();
}

export async function markContactedAction(personId: string) {
  await requireAuth();
  markContacted(id(personId), localDay(new Date()));
  refresh();
}

export async function deletePersonAction(personId: string) {
  await requireAuth();
  deletePerson(id(personId));
  refresh();
}

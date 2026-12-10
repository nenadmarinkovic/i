import { connection } from "next/server";

import { TodoList } from "@/components/todo-list";
import { addDays, localDay, startOfDay } from "@/lib/dates";
import { todos } from "@/lib/todos";

export async function Todo() {
  await connection();
  const now = new Date();
  return <TodoList items={todos(startOfDay(now))} today={localDay(now)} tomorrow={localDay(addDays(now, 1))} />;
}

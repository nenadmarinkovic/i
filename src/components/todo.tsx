import { connection } from "next/server";

import { TodoList } from "@/components/todo-list";
import { startOfDay } from "@/lib/dates";
import { todos } from "@/lib/todos";

export async function Todo() {
  await connection();
  return <TodoList items={todos(startOfDay(new Date()))} />;
}

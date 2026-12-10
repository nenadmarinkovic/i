import { connection } from "next/server";

import { TaskList } from "@/components/task-list";
import { macSeen } from "@/lib/commands";
import { addDays, localDay, startOfDay } from "@/lib/dates";
import type { View } from "@/components/task-list";
import { MORNING, projects, tasks } from "@/lib/tasks";
import { clockNow } from "@/lib/when";

function macInfo(now: Date) {
  const seen = macSeen();
  return seen ? { seen: seen.toISOString(), age: Math.max(0, (now.getTime() - seen.getTime()) / 1000) } : null;
}

export async function Tasks({ by }: { by: Promise<View> }) {
  await connection();
  const now = new Date();
  return (
    <TaskList
      items={tasks(startOfDay(now))}
      today={localDay(now)}
      tomorrow={localDay(addDays(now, 1))}
      now={clockNow(now)}
      mac={macInfo(now)}
      morning={MORNING}
      projects={projects()}
      by={await by}
    />
  );
}

import { connection } from "next/server";

import { ReminderList } from "@/components/reminder-list";
import { addDays, localDay, startOfDay } from "@/lib/dates";
import { macSeen } from "@/lib/commands";
import { MORNING, reminders } from "@/lib/reminders";
import { clockNow } from "@/lib/when";

function macInfo(now: Date) {
  const seen = macSeen();
  return seen ? { seen: seen.toISOString(), age: Math.max(0, (now.getTime() - seen.getTime()) / 1000) } : null;
}

export async function Reminders() {
  await connection();
  const now = new Date();
  return (
    <ReminderList
      items={reminders(startOfDay(now))}
      today={localDay(now)}
      tomorrow={localDay(addDays(now, 1))}
      now={clockNow(now)}
      mac={macInfo(now)}
      morning={MORNING}
    />
  );
}

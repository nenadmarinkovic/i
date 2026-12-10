import { connection } from "next/server";

import { ReminderList } from "@/components/reminder-list";
import { addDays, localDay, startOfDay } from "@/lib/dates";
import { reminders } from "@/lib/reminders";
import { clockNow } from "@/lib/when";

export async function Reminders() {
  await connection();
  const now = new Date();
  return (
    <ReminderList
      items={reminders(startOfDay(now))}
      today={localDay(now)}
      tomorrow={localDay(addDays(now, 1))}
      now={clockNow(now)}
    />
  );
}

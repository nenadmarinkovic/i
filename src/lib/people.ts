import "server-only";

import { addDays, daysBetween, localDay } from "@/lib/dates";
import { db } from "@/lib/db";

export type Person = {
  id: string;
  name: string;
  followUp: string | null;
  everyDays: number | null;
  lastContact: string | null;
  birthday: string | null;
};

export type PersonInput = Omit<Person, "id">;

export const BIRTHDAY_WINDOW_DAYS = 30;

export function allPeople(): Person[] {
  return db
    .prepare(
      `SELECT id, name, follow_up AS followUp, every_days AS everyDays, last_contact AS lastContact, birthday
       FROM people ORDER BY name COLLATE NOCASE`,
    )
    .all()
    .map((row) => ({ ...row }) as Person);
}

export function savePerson(id: string, input: PersonInput) {
  db.prepare(
    `INSERT INTO people (id, name, follow_up, every_days, last_contact, birthday, created_at)
     VALUES (:id, :name, :followUp, :everyDays, :lastContact, :birthday, :createdAt)
     ON CONFLICT (id) DO UPDATE SET
       name = excluded.name,
       follow_up = excluded.follow_up,
       every_days = excluded.every_days,
       last_contact = excluded.last_contact,
       birthday = excluded.birthday`,
  ).run({ id, ...input, createdAt: new Date().toISOString() });
}

export function markContacted(id: string, day: string) {
  db.prepare("UPDATE people SET last_contact = ?, follow_up = NULL WHERE id = ?").run(day, id);
}

export function deletePerson(id: string) {
  db.prepare("DELETE FROM people WHERE id = ?").run(id);
}

function nextBirthday(birthday: string, today: Date) {
  const [month, day] = birthday.split("-").map(Number);
  for (let year = today.getFullYear(); ; year++) {
    const date = new Date(year, month - 1, day);
    if (date.getMonth() !== month - 1) continue;
    if (localDay(date) >= localDay(today)) return date;
  }
}

export function peopleToday(now: Date) {
  const people = allPeople();
  const today = localDay(now);

  const followUps = people.filter((p) => p.followUp);

  const overdue = people
    .filter((p) => !p.followUp && p.everyDays)
    .map((p) => ({ ...p, since: p.lastContact ? daysBetween(p.lastContact, today) : null }))
    .filter((p) => p.since === null || p.since >= p.everyDays!)
    .sort((a, b) => (b.since ?? Infinity) - (a.since ?? Infinity));

  const limit = localDay(addDays(now, BIRTHDAY_WINDOW_DAYS));
  const birthdays = people
    .filter((p) => p.birthday)
    .map((p) => {
      const date = nextBirthday(p.birthday!, now);
      return { ...p, date: localDay(date), inDays: daysBetween(today, localDay(date)) };
    })
    .filter((p) => p.date <= limit)
    .sort((a, b) => a.inDays - b.inDays);

  return { total: people.length, followUps, overdue, birthdays };
}

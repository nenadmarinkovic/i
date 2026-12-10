import { connection } from "next/server";

import { PeopleBoard } from "@/components/people-board";
import { localDay } from "@/lib/dates";
import { allPeople, peopleToday } from "@/lib/people";

export async function People() {
  await connection();
  const now = new Date();
  return <PeopleBoard today={localDay(now)} everyone={allPeople()} {...peopleToday(now)} />;
}

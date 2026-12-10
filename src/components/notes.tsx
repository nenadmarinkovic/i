import { connection } from "next/server";

import { NoteBoard } from "@/components/note-board";
import { notes } from "@/lib/notes";

export async function Notes({
  searchParams,
}: {
  searchParams: Promise<{ id?: string | string[]; new?: string | string[] }>;
}) {
  await connection();
  const params = await searchParams;
  const id = typeof params.id === "string" ? params.id : null;
  return (
    <NoteBoard items={notes()} initial={id} fresh={params.new !== undefined} />
  );
}

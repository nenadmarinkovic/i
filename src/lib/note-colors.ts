export const NOTE_COLORS = {
  yellow: { label: "Yellow", note: "bg-[#fcefa1] text-[#3b3410] dark:bg-[#4a4322] dark:text-[#f6edc2]", soft: "bg-[#fbf4cc] text-[#3b3410] dark:bg-[#302c1d] dark:text-[#f6edc2]", swatch: "bg-[#f5dc5a]" },
  pink: { label: "Pink", note: "bg-[#fbd6e0] text-[#4a1f2b] dark:bg-[#4d2833] dark:text-[#fadbe3]", soft: "bg-[#fae7eb] text-[#4a1f2b] dark:bg-[#321f26] dark:text-[#fadbe3]", swatch: "bg-[#f29bb3]" },
  blue: { label: "Blue", note: "bg-[#d3e7fb] text-[#16324a] dark:bg-[#203a52] dark:text-[#d6e9fb]", soft: "bg-[#e6f0f9] text-[#16324a] dark:bg-[#1b2835] dark:text-[#d6e9fb]", swatch: "bg-[#8cc1f2]" },
  green: { label: "Green", note: "bg-[#d8f0cf] text-[#1f3a1c] dark:bg-[#263f24] dark:text-[#d9f0d1]", soft: "bg-[#e9f4e2] text-[#1f3a1c] dark:bg-[#1e2a1e] dark:text-[#d9f0d1]", swatch: "bg-[#9fd88d]" },
  lilac: { label: "Lilac", note: "bg-[#e4dbfb] text-[#2e2350] dark:bg-[#352c52] dark:text-[#e6defb]", soft: "bg-[#efeaf9] text-[#2e2350] dark:bg-[#262135] dark:text-[#e6defb]", swatch: "bg-[#b9a5f2]" },
  peach: { label: "Peach", note: "bg-[#fde1c8] text-[#4a2a12] dark:bg-[#4d3321] dark:text-[#fde3cc]", soft: "bg-[#fbede0] text-[#4a2a12] dark:bg-[#32251d] dark:text-[#fde3cc]", swatch: "bg-[#f7b27a]" },
} as const;

export type NoteColor = keyof typeof NOTE_COLORS;

export const COLOR_NAMES = Object.keys(NOTE_COLORS) as NoteColor[];

const hash = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

export function isNoteColor(value: unknown): value is NoteColor {
  return typeof value === "string" && value in NOTE_COLORS;
}

export function noteColor(note: { id: string; color: string | null }): NoteColor {
  return isNoteColor(note.color) ? note.color : COLOR_NAMES[hash(note.id) % COLOR_NAMES.length];
}

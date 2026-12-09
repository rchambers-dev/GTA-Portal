import { addDays } from "./plan-due";

export type NoteUntilPreset = "today" | "week" | "fortnight" | "month";

export function noteUntilPresets(today: string): Record<NoteUntilPreset, string> {
  const [year, month, day] = today.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const friday = addDays(today, (5 - weekday + 7) % 7);
  return {
    today,
    week: friday,
    fortnight: addDays(today, 14),
    month: addDays(today, 28),
  };
}

export const NOTE_UNTIL_PRESETS: { id: NoteUntilPreset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "week", label: "This week" },
  { id: "fortnight", label: "2 weeks" },
  { id: "month", label: "1 month" },
];

export function comparePlanNotes(
  a: { notesUntil: string; name: string },
  b: { notesUntil: string; name: string },
  today: string,
): number {
  const left = noteUntilLabel(a.notesUntil, today);
  const right = noteUntilLabel(b.notesUntil, today);
  const due = Number(right.overdue) - Number(left.overdue);
  if (due) return due;
  const until = String(a.notesUntil || "").localeCompare(String(b.notesUntil || ""));
  if (until) return until;
  return a.name.localeCompare(b.name, "en-GB");
}

export function noteUntilLabel(until: string, today: string): { overdue: boolean; label: string } {
  if (!until) return { overdue: true, label: "Add an end date so this is not forgotten" };
  if (until < today) return { overdue: true, label: `Check this — ended ${formatNoteDate(until)}` };
  if (until === today) return { overdue: false, label: "Until today" };
  return { overdue: false, label: `Until ${formatNoteDate(until)}` };
}

export function holdUntilPresets(today: string): { week: string; fortnight: string; month: string } {
  return {
    week: addDays(today, 7),
    fortnight: addDays(today, 14),
    month: addDays(today, 28),
  };
}

export const HOLD_UNTIL_PRESETS: { id: keyof ReturnType<typeof holdUntilPresets>; label: string }[] = [
  { id: "week", label: "1 week" },
  { id: "fortnight", label: "2 weeks" },
  { id: "month", label: "1 month" },
];

export function holdBadgeLabel(until: string): string {
  return `On hold until ${formatNoteDate(until)}`;
}

export function fillDayPeople<T extends { gtaId: string; counter: string; holdUntil: string }>(
  people: T[],
  placedIds: Iterable<string>,
): T[] {
  const placed = new Set(placedIds);
  return people.filter((person) => person.counter === "to_book" && !person.holdUntil && !placed.has(person.gtaId));
}

/** Visits Fill Day managed to fit, and the ones the return time left out. */
export function visitsThatFit<T extends { gtaId: string }>(
  allowed: T[],
  packedIds: Iterable<string>,
): { placed: T[]; leftOut: T[] } {
  const packed = new Set(packedIds);
  const placed: T[] = [];
  const leftOut: T[] = [];
  for (const person of allowed) {
    if (packed.has(person.gtaId)) placed.push(person);
    else leftOut.push(person);
  }
  return { placed, leftOut };
}

/**
 * Refuse the day only when nobody fits before the return time.
 * A postcode that cannot be found is reported separately, and a partial day is kept.
 */
export function fillDayRejected(placedCount: number, allowedCount: number, missingCount: number): boolean {
  return allowedCount > 0 && placedCount === 0 && missingCount === 0;
}

export function formatNoteDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

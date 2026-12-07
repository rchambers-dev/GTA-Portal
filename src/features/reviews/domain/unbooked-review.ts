/** A last-minute completion can be undone for seven days after the date it was recorded on. */
export function withinUndoWindow(actualOn: string, today: string): boolean {
  const actual = Date.parse(`${actualOn.slice(0, 10)}T00:00:00Z`);
  const now = Date.parse(`${today.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(actual) || Number.isNaN(now)) return false;
  const days = Math.round((now - actual) / 86400000);
  return days >= 0 && days <= 7;
}

/**
 * plan_counters sends a new open review to Waiting unless its pack is already
 * To book or Reviewed. Completing the old review opens that waiting pack.
 */
export function counterForOpenPack(stage: string | null): "waiting" | "to_book" {
  if (stage === "to_book" || stage === "reviewed") return "to_book";
  return "waiting";
}

export function unbookedConfirmation(name: string, completedOn: string, removedDays: string[]): string {
  const [year, month, day] = completedOn.slice(0, 10).split("-").map(Number);
  const when = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const done = `${name}'s review was marked completed on ${when}.`;
  if (!removedDays.length) return done;
  const days = removedDays.map((date) => {
    const [y, m, d] = date.slice(0, 10).split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  });
  return `${done} Taken off ${days.join(", ")}.`;
}

export function routeStopsOnly<T extends { completed: boolean }>(stops: T[]): T[] {
  return stops.filter((stop) => !stop.completed);
}

/** Mark completed is only offered on the Plan To book column. */
export function showMarkCompleted(counter: string): boolean {
  return counter === "to_book";
}

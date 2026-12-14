/** Stops the Plan actually draws and will accept another drop against. */
export function visiblePlannedStops<T extends { gtaId: string; completed: boolean }>(
  stops: readonly T[],
  hidden: readonly string[],
  date: string,
): T[] {
  return stops.filter((stop) => !stop.completed && !hidden.includes(`${date}:${stop.gtaId}`));
}

export function alreadyOnDayMessage(name: string, visible: readonly { gtaId: string }[], gtaId: string): string | null {
  return visible.some((stop) => stop.gtaId === gtaId) ? `${name} is already on this day.` : null;
}

export function hideKey(date: string, gtaId: string): string {
  return `${date}:${gtaId}`;
}

export function withoutHideKey(hidden: readonly string[], key: string): string[] {
  return hidden.filter((item) => item !== key);
}

export function withHideKey(hidden: readonly string[], key: string): string[] {
  return hidden.includes(key) ? [...hidden] : [...hidden, key];
}

/** Drop hide keys for this date once the server no longer has that stop. Other dates stay. */
export function withoutStaleHides(hidden: readonly string[], date: string, serverIds: readonly string[]): string[] {
  const ids = new Set(serverIds);
  const prefix = `${date}:`;
  return hidden.filter((key) => {
    if (!key.startsWith(prefix)) return true;
    return ids.has(key.slice(prefix.length));
  });
}

/** A server snapshot may replace the overlay only when no newer route edit is still open. */
export function acceptServerRoute(clientVersion: number, acknowledgedVersion: number): boolean {
  return clientVersion === acknowledgedVersion;
}

export function routeSaveOutcome(result: { ok: boolean; replaced?: boolean }): {
  restore: boolean;
  superseded: boolean;
  saved: boolean;
} {
  if (result.replaced) return { restore: false, superseded: true, saved: false };
  if (!result.ok) return { restore: true, superseded: false, saved: false };
  return { restore: false, superseded: false, saved: true };
}

/** A failed save restores the last acknowledged route. A newer drag keeps the screen. */
export function routeSaveDecision(input: {
  outcome: { restore: boolean; superseded: boolean };
  startedGeneration: number;
  latestGeneration: number;
  startedVersion: number;
  latestVersion: number;
}): "restore" | "superseded" | "saved" {
  const stale = input.startedGeneration !== input.latestGeneration || input.startedVersion !== input.latestVersion;
  if (input.outcome.superseded || stale) return "superseded";
  if (input.outcome.restore) return "restore";
  return "saved";
}

/** Only the newest fitStops result may write times onto the cards. */
export function fitResultApplies(startedGeneration: number, latestGeneration: number): boolean {
  return startedGeneration === latestGeneration;
}

/** The list the next fit must use, so a second drop is not calculated from a stale snapshot. */
export function stopsForNextFit<T extends { gtaId: string }>(current: readonly T[], additions: readonly T[]): T[] {
  const seen = new Set(current.map((stop) => stop.gtaId));
  return [...current, ...additions.filter((stop) => !seen.has(stop.gtaId))];
}

export function planDayPrimaryAction(input: {
  dayCompleted: boolean;
  accepted: boolean;
  plannedCount: number;
  completedReviewCount: number;
}): "locked" | "accept" | "complete" | "complete-empty" | "none" {
  if (input.dayCompleted) return "locked";
  if (input.plannedCount > 0) return input.accepted ? "complete" : "accept";
  if (input.completedReviewCount > 0) return "complete-empty";
  return "none";
}

export function completeEmptyDayAllowed(date: string, today: string): boolean {
  return date <= today;
}

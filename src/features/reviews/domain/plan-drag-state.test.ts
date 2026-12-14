import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stopTimeIsHeld } from "./plan-drive";
import {
  acceptServerRoute,
  alreadyOnDayMessage,
  completeEmptyDayAllowed,
  fitResultApplies,
  hideKey,
  planDayPrimaryAction,
  routeSaveDecision,
  routeSaveOutcome,
  stopsForNextFit,
  visiblePlannedStops,
  withHideKey,
  withoutHideKey,
  withoutStaleHides,
} from "./plan-drag-state";

const date = "2026-12-10";
const rian = { gtaId: "GTA-000141", name: "Rian Milton", completed: false };

describe("already on this day", () => {
  it("ignores a stop that is only hidden, so it can be added again and shown", () => {
    const hidden = withHideKey([], hideKey(date, rian.gtaId));
    const visible = visiblePlannedStops([rian], hidden, date);
    expect(visible).toEqual([]);
    expect(alreadyOnDayMessage(rian.name, visible, rian.gtaId)).toBeNull();
    const cleared = withoutHideKey(hidden, hideKey(date, rian.gtaId));
    expect(visiblePlannedStops([rian], cleared, date).map((stop) => stop.name)).toEqual(["Rian Milton"]);
  });

  it("drops a hide key once the server no longer has the stop", () => {
    const hidden = [hideKey(date, rian.gtaId), hideKey("2026-12-11", "GTA-000099")];
    expect(withoutStaleHides(hidden, date, [])).toEqual([hideKey("2026-12-11", "GTA-000099")]);
    expect(withoutStaleHides(hidden, date, [rian.gtaId])).toEqual(hidden);
  });

  it("does not treat a completed stop as blocking a new drop", () => {
    const visible = visiblePlannedStops([{ ...rian, completed: true }], [], date);
    expect(alreadyOnDayMessage(rian.name, visible, rian.gtaId)).toBeNull();
  });
});

describe("route save and fit races", () => {
  it("does not let an older server refresh clear a newer overlay", () => {
    expect(acceptServerRoute(2, 1)).toBe(false);
    expect(acceptServerRoute(2, 2)).toBe(true);
  });

  it("restores only a failed save, and leaves a superseded save to the newer one", () => {
    expect(routeSaveOutcome({ ok: false, replaced: true })).toEqual({ restore: false, superseded: true, saved: false });
    expect(routeSaveOutcome({ ok: false, replaced: false })).toEqual({ restore: true, superseded: false, saved: false });
    expect(routeSaveOutcome({ ok: true })).toEqual({ restore: false, superseded: false, saved: true });
    const failed = routeSaveOutcome({ ok: false });
    expect(routeSaveDecision({
      outcome: failed,
      startedGeneration: 2,
      latestGeneration: 2,
      startedVersion: 4,
      latestVersion: 4,
    })).toBe("restore");
    expect(routeSaveDecision({
      outcome: failed,
      startedGeneration: 1,
      latestGeneration: 2,
      startedVersion: 3,
      latestVersion: 4,
    })).toBe("superseded");
  });

  it("ignores a superseded fit and keeps both apprentices on the latest list", () => {
    expect(fitResultApplies(1, 2)).toBe(false);
    expect(fitResultApplies(2, 2)).toBe(true);
    const first = stopsForNextFit([], [{ gtaId: "a" }]);
    const second = stopsForNextFit(first, [{ gtaId: "b" }]);
    expect(second.map((stop) => stop.gtaId)).toEqual(["a", "b"]);
  });
});

describe("held times", () => {
  const free = { verified: false, locked: false, appointmentOn: null as string | null };

  it("does not pin a slot because of an appointment on another day", () => {
    expect(stopTimeIsHeld({ ...free, appointmentOn: "2026-12-18" }, "2026-12-10")).toBe(false);
    expect(stopTimeIsHeld({ ...free, appointmentOn: "2026-12-10" }, "2026-12-10")).toBe(true);
    expect(stopTimeIsHeld({ ...free, verified: true, appointmentOn: "2026-12-18" }, "2026-12-10")).toBe(true);
    expect(stopTimeIsHeld({ ...free, locked: true }, "2026-12-10")).toBe(true);
    expect(stopTimeIsHeld({ ...free, accepted: true }, "2026-12-10")).toBe(true);
  });
});

describe("plan screen wiring", () => {
  const plan = readFileSync(new URL("../screens/PlanView.tsx", import.meta.url), "utf8");
  const migration = readFileSync(
    new URL("../../../../supabase/migrations/20261214103000_complete_review_day_without_stops.sql", import.meta.url),
    "utf8",
  );
  const live = readFileSync(
    new URL("../../../../supabase/migrations/20261130142351_fix_rebalance_unqualified_delete.sql", import.meta.url),
    "utf8",
  );

  it("takes a stop off the overlay immediately and drops the hide key after a successful save", () => {
    const takeOff = plan.slice(plan.indexOf("async function takeOff"), plan.indexOf("async function reorderStop"));
    expect(takeOff).toContain("withHideKey");
    expect(takeOff).toContain("withoutHideKey");
    expect(takeOff).toContain("holdStops(selectedDate, remaining)");
    expect(takeOff).toContain("holdStops(selectedDate, next)");
    expect(takeOff).not.toContain("appointmentOn");
  });

  it("checks a drop against the visible stops and clears that hide key", () => {
    const drop = plan.slice(plan.indexOf("async function dropPerson"), plan.indexOf("async function takeOff"));
    expect(drop).toContain("alreadyOnDayMessage");
    expect(drop).toContain("withoutHideKey");
    expect(drop).not.toContain("activeDay.stops.some");
  });

  it("does not paint blank placeholder times, and a newer fit owns the cards", () => {
    const place = plan.slice(plan.indexOf("async function placePeople"), plan.indexOf("async function paperReturn"));
    expect(place).toContain("stopsForNextFit");
    expect(place).toContain("fitResultApplies");
    expect(place).toContain("arriveMinutes == null");
    expect(place).not.toContain("saving: true");
  });

  it("keeps the current complete_review_day rejection until the new migration is applied", () => {
    expect(live).toContain("Pick at least one learner");
    expect(migration).toContain("NOT APPLIED");
    expect(migration).toContain("if cardinality(v_ids) = 0 then");
    expect(migration).toContain("A future day cannot be completed");
    expect(migration).toContain("undo_unbooked_review");
    expect(migration).not.toContain("create or replace function public.undo_unbooked_review");
    const empty = migration.slice(migration.indexOf("if cardinality(v_ids) = 0 then"), migration.indexOf("foreach v_id"));
    expect(empty).not.toContain("complete_review");
    expect(empty).toContain("return;");
  });
});

describe("completed-only day", () => {
  it("offers Mark route completed when the only records are completed reviews", () => {
    expect(planDayPrimaryAction({
      dayCompleted: false,
      accepted: false,
      plannedCount: 0,
      completedReviewCount: 2,
    })).toBe("complete-empty");
    expect(completeEmptyDayAllowed("2026-12-10", "2026-12-11")).toBe(true);
    expect(completeEmptyDayAllowed("2026-12-12", "2026-12-11")).toBe(false);
  });

  it("switches back to Accept Route once a planned stop is on the day", () => {
    expect(planDayPrimaryAction({
      dayCompleted: false,
      accepted: false,
      plannedCount: 1,
      completedReviewCount: 2,
    })).toBe("accept");
    expect(planDayPrimaryAction({
      dayCompleted: true,
      accepted: true,
      plannedCount: 0,
      completedReviewCount: 2,
    })).toBe("locked");
  });
});

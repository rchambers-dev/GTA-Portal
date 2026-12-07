import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { counterForOpenPack, routeStopsOnly, showMarkCompleted, unbookedConfirmation, withinUndoWindow } from "./unbooked-review";

const sql = readFileSync(
  new URL("../../../../supabase/migrations/20261207095345_record_unbooked_review.sql", import.meta.url),
  "utf8",
);
const counters = readFileSync(
  new URL("../../../../supabase/migrations/20261204091145_plan_counters_in_learning.sql", import.meta.url),
  "utf8",
);

describe("last-minute review rules", () => {
  it("allows undo for seven days after the completed date and not after", () => {
    expect(withinUndoWindow("2026-12-01", "2026-12-08")).toBe(true);
    expect(withinUndoWindow("2026-12-01", "2026-12-09")).toBe(false);
    expect(withinUndoWindow("2026-12-10", "2026-12-01")).toBe(false);
  });

  it("names the days a learner was taken off", () => {
    expect(unbookedConfirmation("Ben Noble", "2026-12-04", [])).toBe("Ben Noble's review was marked completed on 4 Dec 2026.");
    expect(unbookedConfirmation("Ben Noble", "2026-12-04", ["2026-12-08"])).toContain("Taken off");
    expect(unbookedConfirmation("Ben Noble", "2026-12-04", ["2026-12-08"])).toContain("Tue 8 Dec");
  });

  it("offers Mark completed only on the To book column", () => {
    expect(showMarkCompleted("to_book")).toBe(true);
    expect(showMarkCompleted("waiting")).toBe(false);
    expect(showMarkCompleted("locked")).toBe(false);
    expect(showMarkCompleted("booked")).toBe(false);
    const plan = readFileSync(new URL("../screens/PlanView.tsx", import.meta.url), "utf8");
    const reviews = readFileSync(new URL("../screens/LearnerReviewsPanel.tsx", import.meta.url), "utf8");
    const control = readFileSync(new URL("../screens/MarkCompletedControl.tsx", import.meta.url), "utf8");
    expect(plan).toContain("showMarkCompleted(person.counter)");
    expect(control).toContain("Mark completed");
    expect(control).not.toContain("Mark review completed");
    expect(control).toContain("<FormField");
    expect(control).toContain("<Select");
    expect(control).not.toContain("<select");
    expect(control).not.toContain('type="date"');
    expect(control).toContain("primaryBtn");
    expect(control).toContain("secondaryBtn");
    expect(reviews).not.toContain("<MarkCompletedControl");
    expect(reviews).toContain("UndoCompletedButton");
  });

  it("keeps a completed stop out of the driving route", () => {
    expect(routeStopsOnly([{ id: "a", completed: false }, { id: "b", completed: true }]).map((stop) => stop.id)).toEqual(["a"]);
  });

  it("returns the learner to Waiting on the new open review, which plan_counters already does", () => {
    expect(counterForOpenPack("waiting")).toBe("waiting");
    expect(counterForOpenPack("with_tutor")).toBe("waiting");
    expect(counterForOpenPack("to_book")).toBe("to_book");
    expect(counters).toContain("else 'waiting'");
    expect(counters).toContain("f.stage in ('to_book', 'reviewed')");
    expect(counters).not.toContain("record_unbooked_review");
  });

  it("records and undoes an unbooked review without a new table", () => {
    expect(sql).toContain("create or replace function public.record_unbooked_review");
    expect(sql).toContain("create or replace function public.undo_unbooked_review");
    expect(sql).toContain("p_completed_on > v_today");
    expect(sql).toContain("from public.calendar_closures as c");
    expect(sql).toContain("from public.learner_exits as x");
    expect(sql).toContain("v_apprentice.status is distinct from 'in_learning'");
    expect(sql).toContain("public.complete_review");
    expect(sql).toContain("h.released_at is null");
    expect(sql).toContain("s.completed is not true");
    expect(sql).toContain("d.completed_at is null");
    expect(sql).toContain("v_rev.actual_on < v_today - 7");
    expect(sql).toContain("e.event_type <> 'created'");
    expect(sql).toContain("set status = 'open'");
    expect(sql).toContain("actual_on = null");
    expect(sql).toContain("set completed = false");
    expect(sql).toContain("s.completed is not true");
    expect(sql).toContain("revoke all on function public.record_unbooked_review(text, date, text, text) from public, anon");
    expect(sql).toContain("grant execute on function public.record_unbooked_review(text, date, text, text) to authenticated, service_role");
    expect(sql).not.toContain("create table");
    expect(sql).not.toContain("add column");
  });
});

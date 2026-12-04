import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  new URL("../../../../supabase/migrations/20261203161700_plan_counters_in_learning.sql", import.meta.url),
  "utf8",
);

describe("plan counters exit filter", () => {
  it("keeps the view shape and leaves off anyone who is not in learning or has an active exit", () => {
    expect(sql).toContain("with (security_invoker = true)");
    expect(sql).toContain("a.status = 'in_learning'");
    expect(sql).toContain("from public.learner_exits e");
    expect(sql).toContain("e.reversed_at is null");
    expect(sql).toContain("revoke all on table public.plan_counters from public, anon;");
    expect(sql).toContain("grant select on table public.plan_counters to authenticated, service_role;");
    expect(sql).toContain("select f.gta_id, f.name, f.tutor, f.stage, f.tutor_hidden, f.appointment_on, f.awaiting_date,");
  });

  it("clears future bookings inside record_learner_exit and does not restore them on reverse", () => {
    expect(sql).toContain("create or replace function public.record_learner_exit");
    expect(sql).not.toContain("reverse_learner_exit");
    expect(sql).toContain("b.appointment_on > p_exit_date");
    expect(sql).toContain("where h.gta_id = p_gta_id");
    expect(sql).toContain("and h.released_at is null");
    expect(sql).toContain("delete from public.review_day_stops as s");
    expect(sql).toContain("s.date_on > p_exit_date");
    expect(sql).toContain("s.completed is not true");
    expect(sql).not.toMatch(/delete\s+from\s+public\.review_bookings/i);
    expect(sql).not.toMatch(/delete\s+from\s+public\.reviews\b/i);
  });
});

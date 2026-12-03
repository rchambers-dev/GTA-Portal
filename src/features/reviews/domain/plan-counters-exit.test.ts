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
    expect(sql).not.toContain("record_learner_exit");
    expect(sql).not.toMatch(/delete\s+from\s+public\.(review_bookings|review_holds|review_day_stops)/i);
  });
});

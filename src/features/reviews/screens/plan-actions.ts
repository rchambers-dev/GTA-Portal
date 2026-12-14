"use server";

import { createSupabaseServerClient } from "@/adapters/supabase/client";
import { getSupabaseEffectiveSession } from "@/adapters/supabase/auth";
import { canAddApprentice } from "@/features/administration/domain/apprentice-record";
import { rebookAppointmentArgs } from "../domain/rebook-appointment";
import { phoneReviewTimeFits } from "../domain/rebook-slots";
import { timeToMinutes, weekdayName } from "../domain/plan-due";
import { readRebookMonth, type RebookMonthDay } from "../domain/plan-repository";
import { revalidatePath } from "next/cache";
import { validateTimeOff, type TimeOffInput } from "../domain/reviewer-time-off";
import { revalidateAnalytics } from "../domain/revalidate-analytics";
import { unbookedConfirmation } from "../domain/unbooked-review";

const DENIED = "You do not have permission to change the plan. Administrator and Management can.";

async function writer() {
  const session = await getSupabaseEffectiveSession();
  if (!session) return { ok: false as const, formError: "Sign in again to change the plan." };
  if (!canAddApprentice(session)) return { ok: false as const, formError: DENIED };
  return { ok: true as const, supabase: await createSupabaseServerClient() };
}

function plainPlanError(message: string): string {
  if (message.includes("review_bookings_no_appointment_for_phone")) {
    return "The phone review was not saved. A phone booking is still not allowed to keep a date and time.";
  }
  if (message.includes("Pick at least one learner")) {
    return "Pick at least one learner. Completing a day with no planned stops needs the database change that has not been applied yet.";
  }
  if (message.includes("release day")) return message.replace(/^.*exception\s*/i, "");
  return message;
}

function fail(error: { message?: string } | null): { ok: false; formError: string } | null {
  if (!error) return null;
  const message = error.message || "";
  if (message.includes("review_bookings_no_appointment_for_phone") || message.includes("release day")) {
    return { ok: false, formError: plainPlanError(message) };
  }
  console.error(message);
  return { ok: false, formError: "The plan could not be saved." };
}

async function saved<T extends { ok: true }>(error: { message?: string } | null, success: T) {
  const failed = fail(error);
  if (failed) return failed;
  await revalidateAnalytics();
  return success;
}

function refreshReviewDates() {
  revalidatePath("/administration/reviews/plan");
  revalidatePath("/management/reviews/plan");
  revalidatePath("/administration/reviews/settings");
  revalidatePath("/management/reviews/settings");
  revalidatePath("/administration/reviews/cycle");
  revalidatePath("/management/reviews/cycle");
  revalidatePath("/administration/account");
  revalidatePath("/management/account");
  revalidatePath("/staff/account");
  revalidatePath("/quality/account");
  revalidatePath("/safeguarding/account");
  revalidatePath("/employer/account");
  revalidatePath("/apprentice/account");
}

export async function saveReviewerTimeOffAction(input: TimeOffInput & { id?: string }) {
  const access = await writer();
  if (!access.ok) return access;
  const session = await getSupabaseEffectiveSession();
  const reviewerId = session?.account.id;
  if (!reviewerId) return { ok: false as const, formError: "Sign in again to save time off." };
  const parsed = validateTimeOff(input);
  if (!parsed.ok) return { ok: false as const, formError: parsed.message };
  const row = {
    reviewer_id: reviewerId,
    kind: parsed.value.kind,
    starts_on: parsed.value.startsOn,
    ends_on: parsed.value.endsOn,
    away_from: parsed.value.awayFrom,
    back_at: parsed.value.backAt,
    work_from: parsed.value.workFrom,
    work_until: parsed.value.workUntil,
    note: parsed.value.note,
  };
  const result = input.id
    ? await access.supabase.from("reviewer_time_off").update(row).eq("id", input.id).eq("reviewer_id", reviewerId)
    : await access.supabase.from("reviewer_time_off").insert(row);
  if (result.error) {
    if (result.error.code === "PGRST205" || /reviewer_time_off/i.test(result.error.message || "")) {
      return { ok: false as const, formError: "Time off is in the migration and is not on the database yet." };
    }
    return { ok: false as const, formError: "That time off could not be saved." };
  }
  refreshReviewDates();
  return { ok: true as const };
}

export async function deleteReviewerTimeOffAction(id: string) {
  const access = await writer();
  if (!access.ok) return access;
  const session = await getSupabaseEffectiveSession();
  const reviewerId = session?.account.id;
  if (!reviewerId) return { ok: false as const, formError: "Sign in again to delete time off." };
  const result = await access.supabase.from("reviewer_time_off").delete().eq("id", id).eq("reviewer_id", reviewerId);
  if (result.error) return { ok: false as const, formError: "That time off could not be deleted." };
  refreshReviewDates();
  return { ok: true as const };
}

function missingRpc(error: { message?: string; code?: string } | null, name: string) {
  if (!error) return null;
  if (error.code === "PGRST202" || (error.message || "").includes(name)) {
    return { ok: false as const, formError: "Receiving a review this way is in the migration and is not on the database yet." };
  }
  return null;
}

export async function recordPaperReturnAction(input: { packId: string }) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("record_paper_review_return", { p_pack_id: input.packId });
  const missing = missingRpc(error, "record_paper_review_return");
  if (missing) return missing;
  const failed = fail(error);
  if (failed) return failed;
  refreshReviewDates();
  await revalidateAnalytics();
  return { ok: true as const };
}

export async function undoPaperReturnAction(input: { packId: string }) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("undo_paper_review_return", { p_pack_id: input.packId });
  const missing = missingRpc(error, "undo_paper_review_return");
  if (missing) return missing;
  const failed = fail(error);
  if (failed) return failed;
  refreshReviewDates();
  await revalidateAnalytics();
  return { ok: true as const };
}

export async function raisePlanConcernAction(input: { gtaId: string; reasonId: string; note: string }) {
  const access = await writer();
  if (!access.ok) return access;
  if (!input.reasonId) return { ok: false as const, formError: "Choose a reason." };
  const { error } = await access.supabase.rpc("raise_concern", {
    p_gta_id: input.gtaId,
    p_reason_id: input.reasonId,
    p_notes: input.note.trim() || null,
    p_raised_on: null,
  });
  const failed = fail(error);
  if (failed) return failed;
  refreshReviewDates();
  await revalidateAnalytics();
  return { ok: true as const };
}

export async function resolvePlanConcernAction(input: { concernId: string; note: string }) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("resolve_concern", {
    p_concern_id: input.concernId,
    p_resolution_note: input.note.trim() || null,
    p_resolved_on: null,
  });
  const failed = fail(error);
  if (failed) return failed;
  refreshReviewDates();
  await revalidateAnalytics();
  return { ok: true as const };
}

export async function pinOnDayAction(input: { date: string; gtaIds: string[] }) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("set_review_day_pins", {
    p_date: input.date,
    p_gta_ids: input.gtaIds,
  });
  return saved(error, { ok: true as const });
}

export async function excludeStopAction(input: {
  date: string;
  gtaId: string;
  /** Free stops only. Locked, verified and booked times are not sent. */
  retimed?: { gtaId: string; arrive: number; leave: number }[];
}) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("exclude_review_day_stop", {
    p_date: input.date,
    p_gta_id: input.gtaId,
  });
  const excluded = fail(error);
  if (excluded) return excluded;
  for (const stop of input.retimed ?? []) {
    if (stop.gtaId === input.gtaId) continue;
    const timed = await access.supabase.rpc("set_review_day_stop_times", {
      p_date: input.date,
      p_gta_id: stop.gtaId,
      p_arrive: stop.arrive,
      p_leave: stop.leave,
    });
    const timeError = fail(timed.error);
    if (timeError) return timeError;
  }
  return { ok: true as const };
}

export async function verifyStopAction(input: {
  date: string;
  gtaId: string;
  verified: boolean;
  arrive: string;
  leave: string;
  dayGtaIds: string[];
}) {
  const access = await writer();
  if (!access.ok) return access;
  const arrive = timeToMinutes(input.arrive);
  const leave = timeToMinutes(input.leave);
  if (input.verified && (arrive == null || leave == null)) {
    return { ok: false as const, formError: "This visit has no time yet, so it can't be verified." };
  }
  const { error } = await access.supabase.rpc("verify_review_day_stop", {
    p_date: input.date,
    p_gta_id: input.gtaId,
    p_verified: input.verified,
    p_arrive: arrive,
    p_leave: leave,
    p_day_gta_ids: input.dayGtaIds,
  });
  const verified = fail(error);
  if (verified) return verified;
  if (!input.verified && arrive != null && leave != null) {
    const timed = await access.supabase.rpc("set_review_day_stop_times", {
      p_date: input.date,
      p_gta_id: input.gtaId,
      p_arrive: arrive,
      p_leave: leave,
    });
    const timeError = fail(timed.error);
    if (timeError) return timeError;
  }
  return { ok: true as const };
}

export async function lockStopAction(input: {
  date: string;
  gtaId: string;
  arrive: string;
  leave: string;
  until: string;
}) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("lock_review_day_stop", {
    p_date: input.date,
    p_gta_id: input.gtaId,
    p_arrive: timeToMinutes(input.arrive),
    p_leave: timeToMinutes(input.leave),
    p_until_minutes: timeToMinutes(input.until) ?? 23 * 60 + 45,
  });
  return saved(error, { ok: true as const });
}

export async function unlockStopAction(input: { gtaId: string }) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("unlock_review_day_stop", { p_gta_id: input.gtaId });
  return saved(error, { ok: true as const });
}

export async function bookReviewAction(input: {
  reviewId: string;
  method: string;
  date: string;
  time: string;
  phoneDay: string;
}) {
  const access = await writer();
  if (!access.ok) return access;
  const method = input.method === "teams" || input.method === "phone" ? input.method : "in_person";
  const minutes = timeToMinutes(input.time);
  if (method === "phone") {
    const day = input.phoneDay.trim();
    if (!day) return { ok: false as const, formError: "Set this learner's release day before booking a phone review." };
    if (input.date && weekdayName(input.date).toLowerCase() !== day.toLowerCase()) {
      return { ok: false as const, formError: "A phone review must be on the learner's release day." };
    }
    if (minutes == null || !phoneReviewTimeFits(minutes)) {
      return { ok: false as const, formError: "A phone review must be between 9:00 and 10:00." };
    }
  }
  const { error } = await access.supabase.rpc("book_review", {
    p_review_id: input.reviewId,
    p_method: method,
    p_on: input.date,
    p_minutes: minutes,
    p_phone_day: method === "phone" ? input.phoneDay.trim() : null,
  });
  return saved(error, { ok: true as const });
}

export async function loadRebookMonthAction(month: string): Promise<{ ok: true; days: RebookMonthDay[] } | { ok: false; formError: string; days: [] }> {
  if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, formError: "That month is not available.", days: [] };
  const session = await getSupabaseEffectiveSession();
  if (!session) return { ok: false, formError: "Sign in again to see that month.", days: [] };
  const supabase = await createSupabaseServerClient();
  const loaded = await readRebookMonth(supabase, month);
  if (loaded.error) return { ok: false, formError: loaded.error, days: [] };
  return { ok: true, days: loaded.days };
}

function phoneBookingError(input: { method: string; date: string | null; releaseDay: string; arriveMinutes: number | null }): string | null {
  if (input.method !== "phone") return null;
  const release = input.releaseDay.trim();
  if (!release) return "Set this learner's release day before booking a phone review.";
  if (!input.date || weekdayName(input.date).toLowerCase() !== release.toLowerCase()) {
    return "A phone review must be on the learner's release day.";
  }
  if (input.arriveMinutes == null || !phoneReviewTimeFits(input.arriveMinutes)) {
    return "A phone review must be between 9:00 and 10:00.";
  }
  return null;
}

export async function rebookAppointmentAction(input: {
  reviewId: string;
  gtaId: string;
  missedDate: string;
  date: string | null;
  method: string;
  releaseDay: string;
  arriveMinutes: number | null;
  leaveMinutes: number | null;
  orderedGtaIds: string[];
  backToQueue: boolean;
}) {
  const access = await writer();
  if (!access.ok) return access;
  if (!input.backToQueue) {
    const phoneError = phoneBookingError(input);
    if (phoneError) return { ok: false as const, formError: phoneError };
  }
  const { error } = await access.supabase.rpc("rebook_review_appointment", rebookAppointmentArgs(input));
  return saved(error, { ok: true as const });
}

export async function clearBookingAction(input: { reviewId: string }) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("clear_review_booking", { p_review_id: input.reviewId });
  return saved(error, { ok: true as const });
}

export async function holdReviewAction(input: { reviewId: string; heldUntil: string; reason: string }) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("hold_review", {
    p_review_id: input.reviewId,
    p_held_until: input.heldUntil,
    p_reason: input.reason.trim(),
  });
  const missing = missingRpc(error, "hold_review");
  if (missing) return missing;
  if (!error) refreshReviewDates();
  return saved(error, { ok: true as const });
}

export async function releaseReviewHoldAction(input: { reviewId: string }) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("release_review_hold", { p_review_id: input.reviewId });
  const missing = missingRpc(error, "release_review_hold");
  if (missing) return missing;
  if (!error) refreshReviewDates();
  return saved(error, { ok: true as const });
}

export async function setNotesAction(input: { reviewId: string; notes: string; until: string }) {
  const access = await writer();
  if (!access.ok) return access;
  const notes = input.notes.trim() || null;
  const planned = await access.supabase.rpc("set_review_plan_note", {
    p_review_id: input.reviewId,
    p_notes: notes,
    p_until: notes ? input.until || null : null,
  });
  if (!planned.error) return { ok: true as const };
  if (!/set_review_plan_note|notes_until/i.test(planned.error.message || "")) return fail(planned.error);
  const { error } = await access.supabase.rpc("set_review_notes", {
    p_review_id: input.reviewId,
    p_notes: notes,
  });
  return saved(error, { ok: true as const, formError: "The note was saved. The end date is waiting for the notes migration." });
}

export async function acceptDayAction(input: {
  date: string;
  stops: { gtaId: string; kind: string; arrive: string; leave: string }[];
}) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("accept_review_day", {
    p_date: input.date,
    p_route: {
      stops: input.stops.map((stop) => ({
        gta_id: stop.gtaId,
        kind: stop.kind || "visit",
        arrive: timeToMinutes(stop.arrive),
        leave: timeToMinutes(stop.leave),
        travel_minutes: 0,
      })),
    },
  });
  return saved(error, { ok: true as const });
}

export async function unlockDayAction(input: { date: string }) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("unlock_review_day", { p_date: input.date });
  return saved(error, { ok: true as const });
}

export async function completeDayAction(input: { date: string; gtaIds: string[] }) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("complete_review_day", {
    p_date: input.date,
    p_gta_ids: input.gtaIds,
  });
  return saved(error, { ok: true as const });
}

export async function reverseSafeguardingAction() {
  return { ok: false as const, formError: "A safeguarding sign-off cannot be undone." };
}

export async function applyRouteAction(input: {
  date: string;
  stops: { gtaId: string; arrive: number; leave: number }[];
}) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("apply_review_day_route", {
    p_date: input.date,
    p_stops: input.stops.map((stop) => ({
      gta_id: stop.gtaId,
      arrive: Math.round(stop.arrive),
      leave: Math.round(stop.leave),
    })),
  });
  return saved(error, { ok: true as const });
}

export async function recordSafeguardingAction(input: { gtaId: string; date: string }) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("record_safeguarding_signoff", {
    p_gta_id: input.gtaId,
    p_signed_on: input.date,
    p_notes: null,
  });
  return saved(error, { ok: true as const });
}

export async function savePlanSettingsAction(input: {
  skipToday: boolean;
  officePostcode: string;
  startTime: string;
  callMinutes: number;
  lunchStart: string;
  lunchMinutes: number;
  returnBy: string;
  stayMinutes: number;
  extraEmails: string;
  hiddenTutorIds: string[];
  outEnabled: boolean;
}) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("update_review_settings", {
    p_skip_today: input.skipToday,
    p_office_postcode: input.officePostcode.trim(),
    p_start_time: input.startTime,
    p_call_minutes: input.callMinutes,
    p_lunch_start: input.lunchStart,
    p_lunch_minutes: input.lunchMinutes,
    p_return_by: input.returnBy,
    p_stay_minutes: input.stayMinutes,
    p_extra_emails: input.extraEmails
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
    p_hidden_tutor_ids: input.hiddenTutorIds,
    p_out_enabled: input.outEnabled,
    p_report_auto_email: true,
  });
  return saved(error, { ok: true as const });
}

function unbookedMessage(message: string): string {
  if (/cannot be in the future/i.test(message)) return "The completed date cannot be in the future.";
  if (/that day is closed/i.test(message)) return "That day is closed.";
  if (/must be a weekday/i.test(message)) return "A review day must be a weekday.";
  if (/has left/i.test(message)) return "This learner has left and cannot have a review recorded.";
  if (/no open review/i.test(message)) return "This learner has no open review.";
  if (/within 7 days/i.test(message)) return "This review can only be undone within 7 days.";
  if (/already been booked|already moved on|already changed/i.test(message)) {
    return "The next review has already moved on, so this cannot be undone.";
  }
  if (/42501|permission|administrator or management/i.test(message)) return DENIED;
  return "The review could not be saved.";
}

export async function recordUnbookedReviewAction(input: {
  gtaId: string;
  name: string;
  completedOn: string;
  method: string;
}) {
  const access = await writer();
  if (!access.ok) return access;
  const method = input.method === "phone" || input.method === "teams" ? input.method : "in_person";
  const { data, error } = await access.supabase.rpc("record_unbooked_review", {
    p_gta_id: input.gtaId,
    p_completed_on: input.completedOn,
    p_method: method,
    p_notes: null,
  });
  if (error) return { ok: false as const, formError: unbookedMessage(error.message || "") };
  const payload = data as { removed_days?: unknown } | null;
  const removed = Array.isArray(payload?.removed_days) ? payload.removed_days.map((day) => String(day).slice(0, 10)) : [];
  refreshReviewDates();
  return { ok: true as const, message: unbookedConfirmation(input.name, input.completedOn, removed) };
}

export async function undoUnbookedReviewAction(input: { reviewId: string }) {
  const access = await writer();
  if (!access.ok) return access;
  const { error } = await access.supabase.rpc("undo_unbooked_review", { p_review_id: input.reviewId });
  if (error) return { ok: false as const, formError: unbookedMessage(error.message || "") };
  refreshReviewDates();
  return { ok: true as const, message: "That completed review was undone." };
}

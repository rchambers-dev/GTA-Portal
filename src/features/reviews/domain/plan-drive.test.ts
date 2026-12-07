import { describe, expect, it } from "vitest";
import { routeSettingsForDay, stopTimeIsHeld } from "./plan-drive";

describe("which stop times Fill day may move", () => {
  it("keeps locked, verified and booked stops, and retimes the rest", () => {
    const free = { verified: false, locked: false, appointmentOn: null };
    expect(stopTimeIsHeld(free)).toBe(false);
    expect(stopTimeIsHeld({ ...free, verified: true })).toBe(true);
    expect(stopTimeIsHeld({ ...free, locked: true })).toBe(true);
    expect(stopTimeIsHeld({ ...free, booked: true })).toBe(true);
    expect(stopTimeIsHeld({ ...free, appointmentOn: "2026-11-16" })).toBe(true);
    expect(stopTimeIsHeld({ ...free, pinnedAt: "2026-12-07T10:52:00.000Z" })).toBe(true);
  });
});

describe("today after 10:00", () => {
  const settings = {
    startTime: "10:00",
    lunchStart: "13:00",
    lunchMinutes: 30,
    returnBy: "16:45",
    stayMinutes: 30,
    callMinutes: 60,
  };

  it("rings everyone for 30 minutes from the rounded clock, verified or not", () => {
    const late = routeSettingsForDay(settings, { date: "2026-12-07", today: "2026-12-07", nowMinutes: 10 * 60 + 52 });
    expect(late.ringLearners).toBe(true);
    expect(late.callsFirst).toBe(true);
    expect(late.callMinutes).toBe(30);
    expect(late.startMinutes).toBe(10 * 60 + 55);
  });

  it("keeps confirmation calls before 10:00 and on a future day", () => {
    const early = routeSettingsForDay(settings, { date: "2026-12-07", today: "2026-12-07", nowMinutes: 9 * 60 + 40 });
    const future = routeSettingsForDay(settings, { date: "2026-12-08", today: "2026-12-07", nowMinutes: 10 * 60 + 52 });
    expect(early.ringLearners).toBeUndefined();
    expect(early.callMinutes).toBe(60);
    expect(early.startMinutes).toBe(10 * 60);
    expect(future.ringLearners).toBeUndefined();
    expect(future.startMinutes).toBe(10 * 60);
  });
});

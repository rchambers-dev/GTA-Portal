import { describe, expect, it } from "vitest";
import { stopTimeIsHeld } from "./plan-drive";

describe("which stop times Fill day may move", () => {
  it("keeps locked, verified and booked stops, and retimes the rest", () => {
    const day = "2026-11-16";
    const free = { verified: false, locked: false, appointmentOn: null };
    expect(stopTimeIsHeld(free, day)).toBe(false);
    expect(stopTimeIsHeld({ ...free, verified: true }, day)).toBe(true);
    expect(stopTimeIsHeld({ ...free, locked: true }, day)).toBe(true);
    expect(stopTimeIsHeld({ ...free, booked: true }, day)).toBe(true);
    expect(stopTimeIsHeld({ ...free, accepted: true }, day)).toBe(true);
    expect(stopTimeIsHeld({ ...free, appointmentOn: day }, day)).toBe(true);
    expect(stopTimeIsHeld({ ...free, appointmentOn: "2026-12-18" }, day)).toBe(false);
  });
});

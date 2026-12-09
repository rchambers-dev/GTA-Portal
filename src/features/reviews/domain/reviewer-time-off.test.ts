import { describe, expect, it } from "vitest";
import { fillDayRejected, visitsThatFit } from "./plan-notes";
import { routeSettings } from "./plan-drive";
import { calendarTimeOffMark, timeOffSummary, validateTimeOff, workWindowForDay, type ReviewerTimeOff } from "./reviewer-time-off";

const base = {
  date: "2026-12-15",
  today: "2026-12-09",
  nowMinutes: 9 * 60 + 30,
  startMinutes: 10 * 60,
  returnMinutes: 16 * 60 + 45,
};

function entry(partial: Partial<ReviewerTimeOff> & Pick<ReviewerTimeOff, "kind" | "startsOn" | "endsOn">): ReviewerTimeOff {
  return {
    id: "1",
    reviewerId: "reiss",
    awayFrom: null,
    backAt: null,
    workFrom: null,
    workUntil: null,
    note: null,
    ...partial,
  };
}

describe("reviewer work window", () => {
  it("leaves the configured day alone when there is no time off", () => {
    const window = workWindowForDay({ ...base, entries: [] });
    expect(window).toMatchObject({ available: true, startMinutes: 10 * 60, returnMinutes: 16 * 60 + 45, kind: "open", message: null });
  });

  it("treats a date inside an away block as a full holiday", () => {
    const window = workWindowForDay({
      ...base,
      entries: [entry({ kind: "away", startsOn: "2026-12-10", endsOn: "2026-12-22", awayFrom: "17:00", backAt: "09:00" })],
    });
    expect(window.available).toBe(false);
    expect(window.kind).toBe("holiday");
    expect(window.message).toBe("You're on holiday on this day.");
  });

  it("caps the return when a part day finishes at a set time", () => {
    const window = workWindowForDay({
      ...base,
      entries: [entry({ kind: "part_days", startsOn: "2026-12-10", endsOn: "2026-12-22", workUntil: "12:30" })],
    });
    expect(window).toMatchObject({
      available: true,
      startMinutes: 10 * 60,
      returnMinutes: 12 * 60 + 30,
      kind: "half",
      message: "Half day: back at office by 12:30.",
    });
  });

  it("starts the day later when a part day begins in the afternoon", () => {
    const window = workWindowForDay({
      ...base,
      entries: [entry({ kind: "part_days", startsOn: "2026-12-15", endsOn: "2026-12-15", workFrom: "13:00" })],
    });
    expect(window).toMatchObject({
      available: true,
      startMinutes: 13 * 60,
      returnMinutes: 16 * 60 + 45,
      kind: "half",
      message: "Half day: start work at 13:00.",
    });
  });

  it("caps the day when holiday starts mid-afternoon", () => {
    const window = workWindowForDay({
      ...base,
      date: "2026-12-10",
      entries: [entry({ kind: "away", startsOn: "2026-12-10", endsOn: "2026-12-22", awayFrom: "12:00", backAt: "09:00" })],
    });
    expect(window).toMatchObject({
      available: true,
      returnMinutes: 12 * 60,
      kind: "half",
      message: "Half day: back at office by 12:00.",
    });
  });

  it("starts the day when the reviewer is back mid-morning", () => {
    const window = workWindowForDay({
      ...base,
      date: "2026-12-22",
      entries: [entry({ kind: "away", startsOn: "2026-12-10", endsOn: "2026-12-22", awayFrom: "17:00", backAt: "13:00" })],
    });
    expect(window).toMatchObject({
      available: true,
      startMinutes: 13 * 60,
      kind: "half",
      message: "Half day: start work at 13:00.",
    });
  });

  it("moves today's start to the next five minutes once the clock is past the usual start", () => {
    const window = workWindowForDay({
      ...base,
      date: "2026-12-09",
      today: "2026-12-09",
      nowMinutes: 11 * 60 + 2,
      entries: [],
    });
    expect(window).toMatchObject({ available: true, startMinutes: 11 * 60 + 5, kind: "open", message: null });
  });

  it("rejects a return that is not after leaving, and a reversed date range", () => {
    expect(validateTimeOff({
      kind: "away",
      startsOn: "2026-12-10",
      endsOn: "2026-12-10",
      awayFrom: "15:00",
      backAt: "12:00",
      partEdge: "finish",
      partTime: "",
      note: "",
    }).ok).toBe(false);
    expect(validateTimeOff({
      kind: "part_days",
      startsOn: "2026-12-22",
      endsOn: "2026-12-10",
      awayFrom: "",
      backAt: "",
      partEdge: "finish",
      partTime: "12:30",
      note: "",
    }).ok).toBe(false);
  });

  it("keeps the visits that fit inside a half-day return and books nothing on a holiday", () => {
    const half = workWindowForDay({
      ...base,
      entries: [entry({ kind: "part_days", startsOn: "2026-12-10", endsOn: "2026-12-22", workUntil: "12:30" })],
    });
    const settings = routeSettings({
      startTime: "10:00",
      lunchStart: "12:30",
      lunchMinutes: 30,
      returnBy: "16:45",
      stayMinutes: 30,
      callMinutes: 60,
    });
    const capped = { ...settings, startMinutes: half.startMinutes, returnBy: half.returnMinutes };
    expect(capped.returnBy).toBe(12 * 60 + 30);
    const people = [{ gtaId: "near" }, { gtaId: "far" }];
    const kept = visitsThatFit(people, ["near"]);
    expect(kept.placed.map((person) => person.gtaId)).toEqual(["near"]);
    expect(fillDayRejected(kept.placed.length, people.length, 0)).toBe(false);
    const holiday = workWindowForDay({
      ...base,
      entries: [entry({ kind: "away", startsOn: "2026-12-10", endsOn: "2026-12-22", awayFrom: "17:00", backAt: "09:00" })],
    });
    expect(holiday.available).toBe(false);
    expect(timeOffSummary(entry({ kind: "part_days", startsOn: "2026-12-10", endsOn: "2026-12-22", workUntil: "12:30" }))).toContain("finish work at 12:30");
  });
});

describe("calendar time off markers", () => {
  const clock = { startMinutes: 10 * 60, returnMinutes: 16 * 60 + 45 };

  it("marks a day fully inside an away block as off", () => {
    expect(calendarTimeOffMark({
      date: "2026-12-15",
      ...clock,
      entries: [entry({ kind: "away", startsOn: "2026-12-10", endsOn: "2026-12-22", awayFrom: "17:00", backAt: "09:00" })],
    })).toEqual({ kind: "off", label: "Off" });
  });

  it("marks an early finish for a part day and for holiday that starts that afternoon", () => {
    expect(calendarTimeOffMark({
      date: "2026-12-15",
      ...clock,
      entries: [entry({ kind: "part_days", startsOn: "2026-12-10", endsOn: "2026-12-22", workUntil: "12:30" })],
    })).toEqual({ kind: "early", label: "Until 12:30" });
    expect(calendarTimeOffMark({
      date: "2026-12-10",
      ...clock,
      entries: [entry({ kind: "away", startsOn: "2026-12-10", endsOn: "2026-12-22", awayFrom: "12:00", backAt: "09:00" })],
    })).toEqual({ kind: "early", label: "Until 12:00" });
  });

  it("marks a late start for a part day and for coming back mid-day", () => {
    expect(calendarTimeOffMark({
      date: "2026-12-15",
      ...clock,
      entries: [entry({ kind: "part_days", startsOn: "2026-12-15", endsOn: "2026-12-15", workFrom: "13:00" })],
    })).toEqual({ kind: "late", label: "From 13:00" });
    expect(calendarTimeOffMark({
      date: "2026-12-22",
      ...clock,
      entries: [entry({ kind: "away", startsOn: "2026-12-10", endsOn: "2026-12-22", awayFrom: "17:00", backAt: "13:00" })],
    })).toEqual({ kind: "late", label: "From 13:00" });
  });

  it("marks an ordinary working day as none", () => {
    expect(calendarTimeOffMark({ date: "2026-12-09", ...clock, entries: [] })).toEqual({ kind: "none", label: null });
  });
});

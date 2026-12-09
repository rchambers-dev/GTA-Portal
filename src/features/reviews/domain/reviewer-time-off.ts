import { minutesToTime, timeToMinutes } from "./plan-due";

export type TimeOffKind = "away" | "part_days";

/** One block of reviewer time off. Times are HH:MM. */
export type ReviewerTimeOff = {
  id: string;
  reviewerId: string;
  kind: TimeOffKind;
  startsOn: string;
  endsOn: string;
  awayFrom: string | null;
  backAt: string | null;
  workFrom: string | null;
  workUntil: string | null;
  note: string | null;
};

export type TimeOffInput = {
  kind: TimeOffKind;
  startsOn: string;
  endsOn: string;
  awayFrom: string;
  backAt: string;
  /** "finish" caps the day. "start" begins the day later. */
  partEdge: "finish" | "start";
  partTime: string;
  note: string;
};

export type WorkWindow = {
  available: boolean;
  startMinutes: number;
  returnMinutes: number;
  kind: "open" | "holiday" | "half";
  message: string | null;
};

const DAY_END = 24 * 60;

export function roundUpFive(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes <= 0) return 0;
  return Math.ceil(minutes / 5) * 5;
}

function clock(value: string | null | undefined): number | null {
  if (!value) return null;
  return timeToMinutes(value.slice(0, 5));
}

function covers(entry: ReviewerTimeOff, date: string): boolean {
  return date >= entry.startsOn && date <= entry.endsOn;
}

/**
 * Working window for one plan day.
 * Time off narrows the configured start and return. On today, once the clock
 * is past the start, the day also begins at the next five-minute mark.
 */
export function workWindowForDay(input: {
  date: string;
  today: string;
  nowMinutes: number;
  startMinutes: number;
  returnMinutes: number;
  entries: ReviewerTimeOff[];
}): WorkWindow {
  let start = input.startMinutes;
  let end = input.returnMinutes;
  if (input.date === input.today && input.nowMinutes > start) {
    start = roundUpFive(input.nowMinutes);
  }
  const afterClock = { start, end };
  let touched = false;

  for (const entry of input.entries) {
    if (!covers(entry, input.date)) continue;
    if (entry.kind === "part_days") {
      const until = clock(entry.workUntil);
      const from = clock(entry.workFrom);
      if (until != null) end = Math.min(end, until);
      if (from != null) start = Math.max(start, from);
      touched = true;
      continue;
    }
    const leave = clock(entry.awayFrom) ?? 0;
    const back = clock(entry.backAt) ?? DAY_END;
    const inside = input.date > entry.startsOn && input.date < entry.endsOn;
    if (inside) {
      start = end;
      touched = true;
      continue;
    }
    if (input.date === entry.startsOn && input.date === entry.endsOn) {
      const morningEnd = Math.min(end, leave);
      const afternoonStart = Math.max(start, back);
      const morning = morningEnd - start;
      const afternoon = end - afternoonStart;
      if (morning <= 0 && afternoon <= 0) {
        start = end;
      } else if (morning >= afternoon) {
        end = morningEnd;
      } else {
        start = afternoonStart;
      }
      touched = true;
      continue;
    }
    if (input.date === entry.startsOn) {
      end = Math.min(end, leave);
      touched = true;
    }
    if (input.date === entry.endsOn) {
      start = Math.max(start, back);
      touched = true;
    }
  }

  if (start >= end) {
    return {
      available: false,
      startMinutes: start,
      returnMinutes: end,
      kind: touched ? "holiday" : "open",
      message: touched ? "You're on holiday on this day." : null,
    };
  }

  const narrowed = start !== afterClock.start || end !== afterClock.end;
  if (!touched || !narrowed) {
    return { available: true, startMinutes: start, returnMinutes: end, kind: "open", message: null };
  }

  const startMoved = start !== afterClock.start;
  const endMoved = end !== afterClock.end;
  let message = `Half day: working ${minutesToTime(start)}–${minutesToTime(end)}.`;
  if (endMoved && !startMoved) message = `Half day: back at office by ${minutesToTime(end)}.`;
  if (startMoved && !endMoved) message = `Half day: start work at ${minutesToTime(start)}.`;
  return { available: true, startMinutes: start, returnMinutes: end, kind: "half", message };
}

export function validateTimeOff(input: TimeOffInput): { ok: true; value: Omit<ReviewerTimeOff, "id" | "reviewerId"> } | { ok: false; message: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startsOn) || !/^\d{4}-\d{2}-\d{2}$/.test(input.endsOn)) {
    return { ok: false, message: "Enter a start date and an end date." };
  }
  if (input.endsOn < input.startsOn) {
    return { ok: false, message: "The end date has to be on or after the start date." };
  }
  const note = input.note.trim();
  if (note.length > 500) return { ok: false, message: "The note is limited to 500 characters." };

  if (input.kind === "away") {
    const awayFrom = clock(input.awayFrom);
    const backAt = clock(input.backAt);
    if (awayFrom == null || backAt == null) {
      return { ok: false, message: "Enter the time you leave and the time you are back." };
    }
    const leave = `${input.startsOn}T${input.awayFrom.slice(0, 5)}`;
    const back = `${input.endsOn}T${input.backAt.slice(0, 5)}`;
    if (back <= leave) return { ok: false, message: "The return has to be after you leave." };
    return {
      ok: true,
      value: {
        kind: "away",
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        awayFrom: input.awayFrom.slice(0, 5),
        backAt: input.backAt.slice(0, 5),
        workFrom: null,
        workUntil: null,
        note: note || null,
      },
    };
  }

  const part = clock(input.partTime);
  if (part == null) return { ok: false, message: "Enter the time you finish or start work." };
  return {
    ok: true,
    value: {
      kind: "part_days",
      startsOn: input.startsOn,
      endsOn: input.endsOn,
      awayFrom: null,
      backAt: null,
      workFrom: input.partEdge === "start" ? input.partTime.slice(0, 5) : null,
      workUntil: input.partEdge === "finish" ? input.partTime.slice(0, 5) : null,
      note: note || null,
    },
  };
}

export type CalendarTimeOffMark = {
  kind: "off" | "early" | "late" | "none";
  label: string | null;
};

/** Calendar marker for a day, ignoring the clock so the cell does not change through the afternoon. */
export function calendarTimeOffMark(input: {
  date: string;
  startMinutes: number;
  returnMinutes: number;
  entries: ReviewerTimeOff[];
}): CalendarTimeOffMark {
  const window = workWindowForDay({
    date: input.date,
    today: "1970-01-01",
    nowMinutes: 0,
    startMinutes: input.startMinutes,
    returnMinutes: input.returnMinutes,
    entries: input.entries,
  });
  if (!window.available || window.kind === "holiday") return { kind: "off", label: "Off" };
  if (window.kind !== "half") return { kind: "none", label: null };
  const startedLater = window.startMinutes > input.startMinutes;
  const finishedEarlier = window.returnMinutes < input.returnMinutes;
  if (finishedEarlier && !startedLater) return { kind: "early", label: `Until ${minutesToTime(window.returnMinutes)}` };
  if (startedLater) return { kind: "late", label: `From ${minutesToTime(window.startMinutes)}` };
  return { kind: "none", label: null };
}

export function timeOffSummary(entry: ReviewerTimeOff): string {
  if (entry.kind === "part_days") {
    const range = entry.startsOn === entry.endsOn ? entry.startsOn : `${entry.startsOn} – ${entry.endsOn}`;
    if (entry.workUntil) return `${range}: finish work at ${entry.workUntil}`;
    return `${range}: start work at ${entry.workFrom}`;
  }
  return `Away ${entry.startsOn} ${entry.awayFrom} – ${entry.endsOn} ${entry.backAt}`;
}

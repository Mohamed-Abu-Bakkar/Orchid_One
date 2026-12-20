export interface TimedAttendanceEvent {
  eventType: "check_in" | "check_out" | "break_start" | "break_end";
  receivedAt: number;
  reviewStatus?: "pending" | "approved" | "rejected";
  systemGenerated?: boolean;
}

type Interval = { start: number; end: number };

function overlapMs(interval: Interval, start: number, end: number): number {
  return Math.max(0, Math.min(interval.end, end) - Math.max(interval.start, start));
}

/** Builds a same-day or overnight shift window from a local work date and shift minute offsets. */
export function getShiftWindow(workDateStartUtc: number, startMinute: number, endMinute: number) {
  if (!Number.isSafeInteger(startMinute) || !Number.isSafeInteger(endMinute) ||
      startMinute < 0 || startMinute >= 1440 || endMinute < 0 || endMinute > 1440 ||
      startMinute === endMinute) throw new Error("INVALID_SHIFT_WINDOW");
  const startAt = workDateStartUtc + startMinute * 60000;
  const endAt = workDateStartUtc + endMinute * 60000 + (endMinute < startMinute ? 86400000 : 0);
  return { startAt, endAt, isOvernight: endMinute < startMinute };
}

/** Splits verified net work into regular time inside the scheduled shift and overtime outside it. */
export function calculateShiftWorkBuckets(
  events: TimedAttendanceEvent[],
  shiftStartAt?: number,
  shiftEndAt?: number,
) {
  const ordered = [...events].sort((a, b) => a.receivedAt - b.receivedAt);
  const work: Interval[] = [];
  const breaks: Interval[] = [];
  let checkIn: number | null = null;
  let breakStart: number | null = null;

  for (const event of ordered) {
    if (event.reviewStatus === "rejected") continue;
    if (event.eventType === "check_in") {
      if (checkIn !== null) throw new Error("INVALID_ATTENDANCE_SEQUENCE");
      checkIn = event.receivedAt;
    } else if (event.eventType === "check_out") {
      if (checkIn === null) throw new Error("INVALID_ATTENDANCE_SEQUENCE");
      work.push({ start: checkIn, end: event.receivedAt });
      if (breakStart !== null) {
        if (event.receivedAt <= breakStart) throw new Error("INVALID_ATTENDANCE_SEQUENCE");
        breaks.push({ start: breakStart, end: event.receivedAt });
        breakStart = null;
      }
      checkIn = null;
    } else if (event.eventType === "break_start") {
      if (checkIn === null || breakStart !== null) throw new Error("INVALID_ATTENDANCE_SEQUENCE");
      breakStart = event.receivedAt;
    } else if (event.eventType === "break_end") {
      if (breakStart === null) throw new Error("INVALID_ATTENDANCE_SEQUENCE");
      breaks.push({ start: breakStart, end: event.receivedAt });
      breakStart = null;
    }
  }
  if (checkIn !== null || breakStart !== null) throw new Error("INCOMPLETE_ATTENDANCE_SEQUENCE");

  const totalWorkMs = work.reduce((sum, interval) => sum + Math.max(0, interval.end - interval.start), 0);
  const totalBreakMs = breaks.reduce((sum, interval) => sum + Math.max(0, interval.end - interval.start), 0);
  const netWorkMs = Math.max(0, totalWorkMs - totalBreakMs);

  if (shiftStartAt === undefined || shiftEndAt === undefined || shiftEndAt <= shiftStartAt) {
    return {
      totalWorkMinutes: Math.floor(totalWorkMs / 60000),
      breakMinutes: Math.floor(totalBreakMs / 60000),
      regularMinutes: Math.floor(netWorkMs / 60000),
      overtimeMinutes: 0,
    };
  }

  const grossRegularMs = work.reduce((sum, interval) => sum + overlapMs(interval, shiftStartAt, shiftEndAt), 0);
  const firstCheckInAt = work[0]?.start;
  const lastCheckOutAt = work[work.length - 1]?.end;
  const graceMs = 10 * 60_000;
  const withinShiftGrace = firstCheckInAt !== undefined && lastCheckOutAt !== undefined &&
    Math.abs(firstCheckInAt - shiftStartAt) <= graceMs &&
    Math.abs(lastCheckOutAt - shiftEndAt) <= graceMs;
  // Breaks are policy-based, not employee-entered: one fixed 30-minute
  // deduction for scheduled shifts of at least eight hours.
  const scheduledMs = shiftEndAt - shiftStartAt;
  const automaticBreakMs = scheduledMs >= 8 * 60 * 60_000 ? 30 * 60_000 : 0;
  const regularGrossMs = withinShiftGrace ? scheduledMs : grossRegularMs;
  const regularMs = Math.max(0, regularGrossMs - automaticBreakMs);
  const payableWorkMs = Math.max(0, totalWorkMs - automaticBreakMs);
  return {
    totalWorkMinutes: Math.floor(totalWorkMs / 60000),
    breakMinutes: Math.floor(automaticBreakMs / 60000),
    regularMinutes: Math.floor(regularMs / 60000),
    overtimeMinutes: withinShiftGrace || ordered.some(event => event.eventType === "check_out" && event.systemGenerated === true) ? 0 : Math.floor(Math.max(0, payableWorkMs - regularMs) / 60000),
  };
}

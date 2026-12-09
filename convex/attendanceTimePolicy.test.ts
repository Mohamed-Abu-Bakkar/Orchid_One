import { describe, expect, it } from "vitest";
import { calculateShiftWorkBuckets, getShiftWindow } from "./attendanceTimePolicy";

const t = (hour: number, minute = 0) => Date.UTC(2026, 10, 16, hour, minute);
const event = (eventType: "check_in"|"check_out"|"break_start"|"break_end", hour: number, minute=0) => ({eventType, receivedAt:t(hour,minute)});

describe("shift-window attendance calculation", () => {
  it("counts early and late work as overtime, regular only inside shift", () => {
    const result = calculateShiftWorkBuckets([
      event("check_in", 11), event("break_start", 14), event("break_end", 14,30), event("check_out", 22),
    ], t(12,30), t(21));
    expect(result.regularMinutes).toBe(8*60);
    expect(result.overtimeMinutes).toBe(90+60);
    expect(result.breakMinutes).toBe(30);
  });

  it("deducts breaks from the relevant regular/overtime buckets", () => {
    const result = calculateShiftWorkBuckets([
      event("check_in", 11), event("break_start", 11,30), event("break_end", 12), event("break_start", 20,30), event("break_end", 21,30), event("check_out", 22),
    ], t(12,30), t(21));
    expect(result.regularMinutes).toBe(8*60);
    expect(result.overtimeMinutes).toBe(90);
  });
});

describe("overnight shift windows", () => {
  it("moves an end time earlier than the start time to the following day", () => {
    const midnight = t(0);
    const window = getShiftWindow(midnight, 22 * 60, 6 * 60);
    expect(window.startAt).toBe(t(22));
    expect(window.endAt).toBe(Date.UTC(2026, 10, 17, 6));
    expect(window.isOvernight).toBe(true);
  });

  it("counts work after midnight inside an overnight scheduled shift", () => {
    const nextDay = (hour:number, minute=0) => Date.UTC(2026, 10, 17, hour, minute);
    const result = calculateShiftWorkBuckets([
      event("check_in", 21, 30),
      event("break_start", 23, 30),
      { eventType:"break_end", receivedAt:nextDay(0) },
      { eventType:"check_out", receivedAt:nextDay(6) },
    ], t(22), nextDay(6));
    expect(result.regularMinutes).toBe(7 * 60 + 30);
    expect(result.overtimeMinutes).toBe(30);
    expect(result.breakMinutes).toBe(30);
  });

  it("supports a shift ending at midnight", () => {
    const window = getShiftWindow(t(0), 16 * 60, 1440);
    expect(window.endAt).toBe(Date.UTC(2026, 10, 17, 0));
    expect(window.isOvernight).toBe(false);
  });

  it("rejects equal start and end times", () => {
    expect(() => getShiftWindow(t(0), 8 * 60, 8 * 60)).toThrow("INVALID_SHIFT_WINDOW");
  });
});

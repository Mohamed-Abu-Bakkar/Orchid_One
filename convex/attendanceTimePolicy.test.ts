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

  it("pays the full scheduled shift when both punches are within the 10-minute grace windows", () => {
    const result = calculateShiftWorkBuckets([
      event("check_in", 8, 55),
      event("break_start", 13),
      event("break_end", 13, 30),
      event("check_out", 18, 5),
    ], t(9), t(18));
    expect(result.regularMinutes).toBe(8 * 60 + 30);
    expect(result.breakMinutes).toBe(30);
    expect(result.overtimeMinutes).toBe(0);
  });

  it("includes the whole shift at the exact 10-minute grace boundaries and suppresses overtime", () => {
    const result = calculateShiftWorkBuckets([
      event("check_in", 8, 50),
      event("check_out", 18, 10),
    ], t(9), t(18));
    expect(result.regularMinutes).toBe(8 * 60 + 30);
    expect(result.overtimeMinutes).toBe(0);
  });

  it("does not apply full-shift grace when either punch exceeds the boundary by one minute", () => {
    const lateCheckIn = calculateShiftWorkBuckets([
      event("check_in", 9, 11),
      event("check_out", 18, 10),
    ], t(9), t(18));
    const lateCheckOut = calculateShiftWorkBuckets([
      event("check_in", 8, 50),
      event("check_out", 18, 11),
    ], t(9), t(18));
    expect(lateCheckIn.regularMinutes).toBe(8 * 60 + 19);
    expect(lateCheckOut.regularMinutes).toBe(8 * 60 + 30);
    expect(lateCheckIn.overtimeMinutes).toBe(0);
    expect(lateCheckOut.overtimeMinutes).toBe(11);
  });

  it("credits full scheduled pay for an arrival within grace and counts all late checkout minutes as overtime", () => {
    const result = calculateShiftWorkBuckets([
      event("check_in", 8, 55),
      event("check_out", 18, 25),
    ], t(9), t(18));
    expect(result.regularMinutes).toBe(8 * 60 + 30);
    expect(result.overtimeMinutes).toBe(25);
  });

  it("does not invoke overtime when checkout is exactly ten minutes late", () => {
    const result = calculateShiftWorkBuckets([
      event("check_in", 9, 5),
      event("check_out", 18, 10),
    ], t(9), t(18));
    expect(result.regularMinutes).toBe(8 * 60 + 30);
    expect(result.overtimeMinutes).toBe(0);
  });

  it("pays actual scheduled overlap when checkout is more than ten minutes early", () => {
    const result = calculateShiftWorkBuckets([
      event("check_in", 9),
      event("check_out", 17, 49),
    ], t(9), t(18));
    expect(result.regularMinutes).toBe(8 * 60 + 19);
    expect(result.overtimeMinutes).toBe(0);
  });

  it("does not grant full-shift pay when either punch exceeds the grace window", () => {
    const result = calculateShiftWorkBuckets([
      event("check_in", 9, 11),
      event("check_out", 18, 5),
    ], t(9), t(18));
    expect(result.regularMinutes).toBe(8 * 60 + 19);
  });

  it("deducts breaks from the relevant regular/overtime buckets", () => {
    const result = calculateShiftWorkBuckets([
      event("check_in", 11), event("break_start", 11,30), event("break_end", 12), event("break_start", 20,30), event("break_end", 21,30), event("check_out", 22),
    ], t(12,30), t(21));
    expect(result.regularMinutes).toBe(8*60);
    expect(result.overtimeMinutes).toBe(150);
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


  it("pays only scheduled overnight hours when the system closes an open session at the following midnight", () => {
    const nextDay = (hour:number, minute=0) => Date.UTC(2026, 10, 17, hour, minute);
    const followingMidnight = Date.UTC(2026, 10, 18, 0) - 1;
    const result = calculateShiftWorkBuckets([
      event("check_in", 22),
      { eventType: "check_out", receivedAt: followingMidnight, systemGenerated: true },
    ], t(22), nextDay(6));
    expect(result.regularMinutes).toBe(7 * 60 + 30);
    expect(result.breakMinutes).toBe(30);
    expect(result.overtimeMinutes).toBe(0);
  });

  it("supports a shift ending at midnight", () => {
    const window = getShiftWindow(t(0), 16 * 60, 1440);
    expect(window.endAt).toBe(Date.UTC(2026, 10, 17, 0));
    expect(window.isOvernight).toBe(false);
  });

  it("deducts a fixed 30 minutes for exactly eight scheduled hours, without double-deducting legacy breaks", () => {
    const result = calculateShiftWorkBuckets([
      event("check_in", 9), event("break_start", 12), event("break_end", 12, 30), event("check_out", 17),
    ], t(9), t(17));
    expect(result.regularMinutes).toBe(7 * 60 + 30);
    expect(result.breakMinutes).toBe(30);
  });

  it("allows checkout after a legacy open break without employee break controls", () => {
    const result = calculateShiftWorkBuckets([
      event("check_in", 9), event("break_start", 12), event("check_out", 17),
    ], t(9), t(17));
    expect(result.regularMinutes).toBe(7 * 60 + 30);
    expect(result.breakMinutes).toBe(30);
  });

  it("does not deduct an automatic break for shifts shorter than eight hours", () => {
    const result = calculateShiftWorkBuckets([
      event("check_in", 9), event("check_out", 16),
    ], t(9), t(16));
    expect(result.regularMinutes).toBe(7 * 60);
    expect(result.breakMinutes).toBe(0);
  });

  it("rejects equal start and end times", () => {
    expect(() => getShiftWindow(t(0), 8 * 60, 8 * 60)).toThrow("INVALID_SHIFT_WINDOW");
  });
});

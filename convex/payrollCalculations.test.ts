import { describe, expect, it } from "vitest";
import {
  calculateRegularMinutes,
  calculateScheduledLeaveMinutes,
  calculateVerifiedWorkIntervals,
  localDateTimeUtc,
} from "./payrollCalculations";

const minute = 60_000;
const at = (hour: number, minuteOfHour = 0) => Date.UTC(2026, 0, 15, hour, minuteOfHour);

describe("hourly payroll attendance calculations", () => {
  it("pays actual worked time for a late arrival and excludes breaks", () => {
    const intervals = calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(9, 30), locationType: "remote" },
      { eventType: "break_start", receivedAt: at(13), locationType: "remote" },
      { eventType: "break_end", receivedAt: at(13, 30), locationType: "remote" },
      { eventType: "check_out", receivedAt: at(18), locationType: "remote" },
    ]);

    expect(intervals).not.toBeNull();
    expect(calculateRegularMinutes(intervals!, at(9), at(18))).toBe(8 * 60);
  });

  it("caps regular hours at shift end so overtime is not double-counted", () => {
    const intervals = calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(9), locationType: "remote" },
      { eventType: "break_start", receivedAt: at(13), locationType: "remote" },
      { eventType: "break_end", receivedAt: at(13, 30), locationType: "remote" },
      { eventType: "check_out", receivedAt: at(19), locationType: "remote" },
    ]);

    expect(intervals).not.toBeNull();
    expect(calculateRegularMinutes(intervals!, at(9), at(18))).toBe(8 * 60 + 30);
    expect(Math.floor((at(19) - at(18)) / minute)).toBe(60);
  });

  it("does not pay work performed before scheduled shift start as regular time", () => {
    const intervals = calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(8), locationType: "remote" },
      { eventType: "check_out", receivedAt: at(18), locationType: "remote" },
    ]);

    expect(intervals).not.toBeNull();
    expect(calculateRegularMinutes(intervals!, at(9), at(18))).toBe(8 * 60 + 30);
  });

  it("uses actual verified work when no shift boundaries are configured", () => {
    const intervals = calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(9), locationType: "remote" },
      { eventType: "break_start", receivedAt: at(13), locationType: "remote" },
      { eventType: "break_end", receivedAt: at(13, 30), locationType: "remote" },
      { eventType: "check_out", receivedAt: at(19), locationType: "remote" },
    ]);

    expect(intervals).not.toBeNull();
    expect(calculateRegularMinutes(intervals!)).toBe(9 * 60 + 30);
  });

  it("excludes incomplete, pending-review, and rejected attendance", () => {
    expect(calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(9) },
    ])).toBeNull();

    expect(calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(9), locationType: "remote", reviewStatus: "pending" },
      { eventType: "check_out", receivedAt: at(18) },
    ])).toBeNull();

    expect(calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(9) },
      { eventType: "check_out", receivedAt: at(18), locationType: "remote", reviewStatus: "rejected" },
    ])).toBeNull();
  });

  it("deducts 30 minutes for an eight-hour shift and ignores legacy break events", () => {
    const intervals = calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(9), locationType: "remote" },
      { eventType: "break_start", receivedAt: at(12), locationType: "remote" },
      { eventType: "break_end", receivedAt: at(12, 30), locationType: "remote" },
      { eventType: "check_out", receivedAt: at(17), locationType: "remote" },
    ]);
    expect(intervals).not.toBeNull();
    expect(calculateRegularMinutes(intervals!, at(9), at(17))).toBe(7 * 60 + 30);
  });

  it("accepts a system-generated midnight checkout and pays only the scheduled overnight shift less break", () => {
    const nextDaySix = Date.UTC(2026, 0, 16, 6);
    const followingMidnight = Date.UTC(2026, 0, 17, 0);
    const intervals = calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(22), locationType: "physical", geofencePassed: true },
      { eventType: "check_out", receivedAt: followingMidnight, locationType: "physical", systemGenerated: true },
    ]);
    expect(intervals).not.toBeNull();
    expect(calculateRegularMinutes(intervals!, at(22), nextDaySix)).toBe(7 * 60 + 30);
  });

  it("closes a legacy open break at checkout for payroll calculation", () => {
    const intervals = calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(9), locationType: "remote" },
      { eventType: "break_start", receivedAt: at(12), locationType: "remote" },
      { eventType: "check_out", receivedAt: at(17), locationType: "remote" },
    ]);
    expect(intervals).not.toBeNull();
    expect(calculateRegularMinutes(intervals!, at(9), at(17))).toBe(7 * 60 + 30);
  });

  it("does not deduct an automatic break for a shift shorter than eight hours", () => {
    const intervals = calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(9), locationType: "remote" },
      { eventType: "check_out", receivedAt: at(16), locationType: "remote" },
    ]);
    expect(intervals).not.toBeNull();
    expect(calculateRegularMinutes(intervals!, at(9), at(16))).toBe(7 * 60);
  });

  it("converts organization-local shift times to UTC correctly", () => {
    const result = localDateTimeUtc("2026-01-15", 9 * 60, "Asia/Kolkata");
    expect(new Date(result).toISOString()).toBe("2026-01-15T03:30:00.000Z");
  });
  it("pays the full scheduled shift when both punches are within the 10-minute grace windows", () => {
    const intervals = calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(8, 55), locationType: "remote" },
      { eventType: "break_start", receivedAt: at(13), locationType: "remote" },
      { eventType: "break_end", receivedAt: at(13, 30), locationType: "remote" },
      { eventType: "check_out", receivedAt: at(18, 5), locationType: "remote" },
    ]);
    expect(intervals).not.toBeNull();
    expect(calculateRegularMinutes(intervals!, at(9), at(18))).toBe(8 * 60 + 30);
  });

  it("includes the full scheduled shift at both exact 10-minute grace boundaries", () => {
    const intervals = calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(8, 50), locationType: "remote" },
      { eventType: "check_out", receivedAt: at(18, 10), locationType: "remote" },
    ]);
    expect(intervals).not.toBeNull();
    expect(calculateRegularMinutes(intervals!, at(9), at(18))).toBe(8 * 60 + 30);
  });

  it("does not grant full-shift grace when either punch is 11 minutes outside the boundary", () => {
    const lateCheckIn = calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(9, 11), locationType: "remote" },
      { eventType: "check_out", receivedAt: at(18, 10), locationType: "remote" },
    ]);
    const lateCheckOut = calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(8, 50), locationType: "remote" },
      { eventType: "check_out", receivedAt: at(18, 11), locationType: "remote" },
    ]);
    expect(lateCheckIn).not.toBeNull();
    expect(lateCheckOut).not.toBeNull();
    expect(calculateRegularMinutes(lateCheckIn!, at(9), at(18))).toBe(8 * 60 + 19);
    expect(calculateRegularMinutes(lateCheckOut!, at(9), at(18))).toBe(8 * 60 + 30);
  });

  it("credits full scheduled shift when arrival is within grace and checkout is later", () => {
    const intervals = calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(8, 55), locationType: "remote" },
      { eventType: "check_out", receivedAt: at(18, 25), locationType: "remote" },
    ]);
    expect(intervals).not.toBeNull();
    expect(calculateRegularMinutes(intervals!, at(9), at(18))).toBe(8 * 60 + 30);
  });

  it("does not grant full shift pay when checkout is more than ten minutes early", () => {
    const intervals = calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(9), locationType: "remote" },
      { eventType: "check_out", receivedAt: at(17, 49), locationType: "remote" },
    ]);
    expect(intervals).not.toBeNull();
    expect(calculateRegularMinutes(intervals!, at(9), at(18))).toBe(8 * 60 + 49);
  });

  it("does not grant full-shift pay when either punch exceeds the 10-minute grace window", () => {
    const intervals = calculateVerifiedWorkIntervals([
      { eventType: "check_in", receivedAt: at(9, 11), locationType: "remote" },
      { eventType: "check_out", receivedAt: at(18, 5), locationType: "remote" },
    ]);
    expect(intervals).not.toBeNull();
    expect(calculateRegularMinutes(intervals!, at(9), at(18))).toBe(8 * 60 + 19);
  });

});
describe("hourly paid leave calculations", () => {
  it("pays a full scheduled shift after configured unpaid breaks", () => {
    expect(calculateScheduledLeaveMinutes(9 * 60, 15 * 60, 30, "full")).toBe(330);
  });

  it("pays half of the scheduled paid shift for either half-day portion", () => {
    expect(calculateScheduledLeaveMinutes(9 * 60, 15 * 60, 30, "first_half")).toBe(165);
    expect(calculateScheduledLeaveMinutes(9 * 60, 15 * 60, 30, "second_half")).toBe(165);
  });

  it("supports overnight shifts", () => {
    expect(calculateScheduledLeaveMinutes(22 * 60, 6 * 60, 30, "full")).toBe(450);
  });

  it("caps leave pay to the scheduled paid time remaining after verified work", () => {
    expect(calculateScheduledLeaveMinutes(9 * 60, 17 * 60, 30, "full", 240)).toBe(210);
    expect(calculateScheduledLeaveMinutes(9 * 60, 17 * 60, 30, "second_half", 240)).toBe(210);
    expect(calculateScheduledLeaveMinutes(9 * 60, 17 * 60, 30, "full", 450)).toBe(0);
  });

  it("returns zero when configured breaks consume the entire shift", () => {
    expect(calculateScheduledLeaveMinutes(9 * 60, 10 * 60, 60, "full")).toBe(0);
  });

  it("rejects invalid shift configurations", () => {
    expect(() => calculateScheduledLeaveMinutes(9 * 60, 9 * 60, 0, "full")).toThrow("INVALID_SCHEDULED_LEAVE_SHIFT");
    expect(() => calculateScheduledLeaveMinutes(9 * 60, 17 * 60, -1, "full")).toThrow("INVALID_SCHEDULED_LEAVE_SHIFT");
  });
});

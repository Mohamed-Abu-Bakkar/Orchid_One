import { describe, expect, it } from "vitest";
import { addIndiaCalendarDays, formatIndiaDate, indiaDateKey, indiaDateParts, ORCHID_TIME_ZONE } from "./timezone";

describe("Orchid One India timezone", () => {
  it("uses Asia/Kolkata for the business date regardless of runtime timezone", () => {
    expect(ORCHID_TIME_ZONE).toBe("Asia/Kolkata");
    expect(indiaDateKey(Date.parse("2026-12-27T18:29:59.999Z"))).toBe("2026-12-27");
    expect(indiaDateKey(Date.parse("2026-12-27T18:30:00.000Z"))).toBe("2026-12-28");
  });
  it("returns India-local date parts", () => {
    expect(indiaDateParts(Date.parse("2026-12-27T18:30:00.000Z"))).toEqual({ year: 2026, month: 12, day: 28 });
  });
  it("moves calendar dates without depending on the device timezone", () => {
    expect(addIndiaCalendarDays("2026-12-28", -1)).toBe("2026-12-27");
    expect(addIndiaCalendarDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("formats timestamps using IST", () => {
    expect(formatIndiaDate(Date.parse("2026-12-27T18:30:00.000Z"), { hour: "2-digit", minute: "2-digit", hour12: false })).toBe("00:00");
  });
});

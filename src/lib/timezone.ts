/** Canonical business timezone for all Orchid One screens and date defaults. */
export const ORCHID_TIME_ZONE = "Asia/Kolkata" as const;

export function indiaDateKey(value: Date | number = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ORCHID_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}

export function indiaDateParts(value: Date | number = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: ORCHID_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value));
  const result = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return { year: Number(result.year), month: Number(result.month), day: Number(result.day) };
}

export function addIndiaCalendarDays(value: string, days: number): string {
  const date = new Date(value + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function formatIndiaDate(value: Date | number, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }): string {
  return new Intl.DateTimeFormat("en-IN", { ...options, timeZone: ORCHID_TIME_ZONE }).format(new Date(value));
}

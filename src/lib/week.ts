// Weeks run Sunday to Saturday in the household's time zone (America/Chicago).
// Dates are plain "YYYY-MM-DD" strings so they never shift with the phone's clock.

export const TIME_ZONE = "America/Chicago";
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function todayIn(timeZone = TIME_ZONE, now = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function toUtc(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

export function dayOfWeek(date: string): number {
  return toUtc(date).getUTCDay(); // 0 = Sunday
}

/** The Sunday on or before the date. */
export function weekStart(date: string): string {
  return addDays(date, -dayOfWeek(date));
}

export function weekDates(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function isValidDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(toUtc(value).getTime());
}

/**
 * Which week's grocery list to show today.
 * A new list starts the Saturday before its week, so Saturday and Sunday mornings see the same list.
 */
export function listWeekFor(today: string): string {
  return dayOfWeek(today) === 6 ? addDays(today, 1) : weekStart(today);
}

export function formatShortDate(date: string): string {
  const d = toUtc(date);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function formatWeekRange(start: string): string {
  return `${formatShortDate(start)} to ${formatShortDate(addDays(start, 6))}`;
}

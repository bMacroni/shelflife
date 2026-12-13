// How often a staple lands on the list, and how to say it in plain words.
// Pure functions so the rules are easy to test.

import { stapleDueThisWeek, type PlanStaple } from "./list-builder";
import { addDays, formatShortDate } from "./week";

export type Frequency = "weekly" | "biweekly-this" | "biweekly-next";

/** The first list week, from `fromWeek` on, that the staple lands on. Null if it's turned off or never due soon. */
export function nextDueWeek(s: PlanStaple, fromWeek: string, lookAhead = 60): string | null {
  if (!s.active) return null;
  for (let i = 0; i < lookAhead; i++) {
    const week = addDays(fromWeek, 7 * i);
    if (stapleDueThisWeek(s, week)) return week;
  }
  return null;
}

/** every_n_weeks and start_week for a frequency picked on the Staples screen. */
export function frequencySettings(choice: Frequency, listWeek: string, currentStart: string) {
  if (choice === "biweekly-this") return { every_n_weeks: 2, start_week: listWeek };
  if (choice === "biweekly-next") return { every_n_weeks: 2, start_week: addDays(listWeek, 7) };
  return { every_n_weeks: 1, start_week: currentStart };
}

export function parseFrequency(value: unknown): Frequency {
  return value === "biweekly-this" || value === "biweekly-next" ? value : "weekly";
}

/** Which frequency option to show as picked. */
export function currentFrequency(s: PlanStaple, listWeek: string): Frequency {
  if ((s.every_n_weeks || 1) < 2) return "weekly";
  const ignoringPause = { ...s, active: true, paused_until: null };
  return stapleDueThisWeek(ignoringPause, listWeek) ? "biweekly-this" : "biweekly-next";
}

/** A short line like "Every other week, next on the Dec 27 list". */
export function describeSchedule(s: PlanStaple, listWeek: string): string {
  if ((s.every_n_weeks || 1) < 2) return "Every week";
  const next = nextDueWeek({ ...s, active: true, paused_until: null }, listWeek);
  if (!next) return "Every other week";
  if (next === listWeek) return "Every other week, on this week's list";
  return `Every other week, next on the ${formatShortDate(next)} list`;
}

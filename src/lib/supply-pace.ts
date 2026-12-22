// Household supplies (diapers, wipes, dish soap and the like): how long each one usually lasts,
// learned from the weeks it was checked off on the list, and whether it's probably due again.
// Pure functions so the rules are easy to test.

import { addDays } from "./week";

const WEEK_MS = 7 * 86400000;

/** Whole weeks from one list week (a Sunday) to another. */
export function weeksBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / WEEK_MS);
}

export type SupplyPace = {
  /** How many different weeks it was bought, up to and including this week. */
  timesBought: number;
  /** The last list week it was checked off, or null if never. */
  lastBought: string | null;
  /** How many weeks it usually lasts, once it has been bought at least twice. */
  lastsWeeks: number | null;
  /** Weeks since it was last bought. */
  weeksSince: number | null;
  /** The list week it's next likely to run out. */
  dueWeek: string | null;
  /** True when this week is its usual time or later. */
  due: boolean;
};

/** How many of the most recent gaps count, so an old habit fades as the kids grow. */
const RECENT_GAPS = 6;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Learns the pace from the list weeks an item was bought (checked off).
 * Uses the middle of the recent gaps, not the average, so one big bulk buy or one forgotten week
 * doesn't throw the guess off.
 */
export function supplyPace(boughtWeeks: string[], currentWeek: string): SupplyPace {
  const weeks = [...new Set(boughtWeeks)].filter((w) => w <= currentWeek).sort();
  const lastBought = weeks.at(-1) ?? null;
  const gaps: number[] = [];
  for (let i = 1; i < weeks.length; i++) gaps.push(weeksBetween(weeks[i - 1], weeks[i]));
  const recent = gaps.filter((g) => g > 0).slice(-RECENT_GAPS);
  const lastsWeeks = recent.length ? Math.max(1, Math.round(median(recent))) : null;
  const weeksSince = lastBought ? weeksBetween(lastBought, currentWeek) : null;
  const dueWeek = lastBought && lastsWeeks ? addDays(lastBought, 7 * lastsWeeks) : null;
  return {
    timesBought: weeks.length,
    lastBought,
    lastsWeeks,
    weeksSince,
    dueWeek,
    due: dueWeek !== null && dueWeek <= currentWeek,
  };
}

function weeksText(n: number): string {
  return n === 1 ? "1 week" : `${n} weeks`;
}

/** One plain line for the Household supplies screen. */
export function describePace(p: SupplyPace): string {
  if (!p.lastBought || p.weeksSince === null) return "Not bought on a list yet. Shelf Life learns after a couple of buys.";
  const when = p.weeksSince === 0 ? "Bought this week" : `Last bought ${weeksText(p.weeksSince)} ago`;
  if (p.lastsWeeks === null) return `${when}. Shelf Life learns how long it lasts after the next buy.`;
  return `${when}. Usually lasts about ${weeksText(p.lastsWeeks)}.`;
}

/** The short reason shown under a "probably due" suggestion on the List tab. */
export function describeDue(p: SupplyPace): string {
  if (p.lastsWeeks === null || p.weeksSince === null) return "";
  return `Usually lasts about ${weeksText(p.lastsWeeks)}, last bought ${weeksText(p.weeksSince)} ago`;
}

/**
 * Whether to suggest it on this week's list: it's due, it isn't on this week's list in any form
 * (on it, in the cart or marked "have it"), and nobody said "not yet" for this week.
 */
export function shouldSuggest(p: SupplyPace, onListThisWeek: boolean, snoozedUntil: string | null, currentWeek: string): boolean {
  if (!p.due || onListThisWeek) return false;
  return !snoozedUntil || snoozedUntil <= currentWeek;
}

/** Common household supplies offered as one-tap adds on the Household supplies screen. */
export const STARTER_SUPPLIES = [
  "diapers",
  "wipes",
  "toilet paper",
  "paper towel",
  "dish soap",
  "dishwasher detergent",
  "laundry detergent",
  "trash bag",
];

// Turning what the AI read off a receipt photo into lines Shelf Life can save.
// Plain functions with no database, so they're easy to test.

import { normalizeName } from "./normalize";
import { isValidDate } from "./week";

export type ReadLine = {
  /** The line as printed, like "GRND BEEF 80/20". */
  text: string;
  /** What the line cost in cents, after any discount on it. */
  price_cents: number;
  /** "2 @ 1.29" is a count of 2. Weighed items count as 1. */
  count: number;
  /** The household item it matches, by name, or null for things not worth tracking (bags, deposits). */
  item: string | null;
};

export type ReadReceipt = {
  store: string | null;
  date: string | null;
  lines: ReadLine[];
  tax_cents: number | null;
  total_cents: number | null;
};

function cents(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(/[$,\s]/g, "")) : NaN;
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

/**
 * Check and tidy the AI's answer. Anything that isn't shaped right is dropped rather than guessed.
 * `candidates` are the household's item names the AI was asked to match against: an item it names
 * that isn't one of them (by matching key) is kept as a new item name.
 */
export function cleanReadReceipt(raw: unknown, candidates: string[]): ReadReceipt | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  const byKey = new Map(candidates.map((name) => [normalizeName(name), name]));

  const lines: ReadLine[] = [];
  for (const entry of Array.isArray(data.lines) ? data.lines : []) {
    if (!entry || typeof entry !== "object") continue;
    const l = entry as Record<string, unknown>;
    const text = typeof l.text === "string" ? l.text.trim().slice(0, 120) : "";
    const price = cents(l.price);
    if (!text || price == null || price === 0 || Math.abs(price) > 100000) continue;
    const count = typeof l.count === "number" && Number.isInteger(l.count) && l.count > 1 && l.count < 100 ? l.count : 1;
    let item: string | null = typeof l.item === "string" && l.item.trim() ? l.item.trim().slice(0, 80) : null;
    if (item) item = byKey.get(normalizeName(item)) ?? item;
    lines.push({ text, price_cents: price, count, item });
  }
  if (lines.length === 0) return null;

  const date = typeof data.date === "string" && isValidDate(data.date) ? data.date : null;
  const store = typeof data.store === "string" && data.store.trim() ? data.store.trim().slice(0, 60) : null;
  return { store, date, lines, tax_cents: cents(data.tax), total_cents: cents(data.total) };
}

/** Which of the household's stores the receipt is from, going by the name printed on it. */
export function matchStore(printed: string | null, stores: { id: string; name: string; is_either: boolean }[]): string | null {
  if (!printed) return null;
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const p = key(printed);
  if (!p) return null;
  const real = stores.filter((s) => !s.is_either && key(s.name));
  return real.find((s) => key(s.name) === p)?.id ?? real.find((s) => p.includes(key(s.name)) || key(s.name).includes(p))?.id ?? null;
}

/** The sum of the lines, to compare with the printed total. */
export function linesTotal(lines: { price_cents: number }[]): number {
  return lines.reduce((sum, l) => sum + l.price_cents, 0);
}

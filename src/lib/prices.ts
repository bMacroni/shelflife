// What things cost: the last price paid for each item at each store, read from saved receipts.
// The helpers below the query are plain functions, so the List tab, Shop mode and tests share them.

import type { Statement } from "./db";

/** Last price paid for one item at one store, per item (a "2 @ 1.29" line counts as 1.29). */
export type LastPrice = { cents: number; date: string };

/** item id → store id → last price. Plain objects, so it can be handed to the phone as is. */
export type PriceBook = Record<string, Record<string, LastPrice>>;

export type PriceRow = { item_id: string; store_id: string; cents: number; date: string };

/** The newest price for every item at every store, from the household's receipts. */
export function lastPricesStatement(householdId: string): Statement {
  return {
    text: `select distinct on (l.item_id, r.store_id)
                  l.item_id, r.store_id, round(l.price_cents::numeric / greatest(l.count, 1))::int as cents,
                  r.purchased_on::text as date
           from receipt_line l join receipt r on r.id = l.receipt_id
           where r.household_id = $1 and l.item_id is not null and r.store_id is not null and l.price_cents > 0
           order by l.item_id, r.store_id, r.purchased_on desc, r.created_at desc, l.position`,
    params: [householdId],
  };
}

export function toPriceBook(rows: PriceRow[]): PriceBook {
  const book: PriceBook = {};
  for (const row of rows) (book[row.item_id] ??= {})[row.store_id] = { cents: row.cents, date: row.date };
  return book;
}

/**
 * The price to expect for an item when shopping at a store: that store's last price if there is one.
 * For items that can come from either store (storeId null or the "Either" store), the lowest known price.
 */
export function expectedPrice(book: PriceBook, itemId: string, storeId: string | null): number | null {
  const prices = book[itemId];
  if (!prices) return null;
  if (storeId && prices[storeId]) return prices[storeId].cents;
  const all = Object.values(prices).map((p) => p.cents);
  return all.length ? Math.min(...all) : null;
}

/** Add up what a set of items should cost. Items with no price yet are counted, not guessed. */
export function estimateTotal(
  book: PriceBook,
  items: { item_id: string; store_id: string | null }[],
  shoppingAt?: string,
): { cents: number; priced: number; unpriced: number } {
  let cents = 0;
  let priced = 0;
  for (const it of items) {
    const p = expectedPrice(book, it.item_id, shoppingAt ?? it.store_id);
    if (p == null) continue;
    cents += p;
    priced++;
  }
  return { cents, priced, unpriced: items.length - priced };
}

/** $2.49, or $12 for whole dollars over $10 so store banners stay short. */
export function formatCents(cents: number, opts: { round?: boolean } = {}): string {
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const text = opts.round && abs >= 1000 ? `$${Math.round(abs / 100)}` : `$${(abs / 100).toFixed(2)}`;
  return negative ? `-${text}` : text;
}

/** "2.49", "$2.49" or "2" typed by a person → cents. Null when it isn't a price. */
export function parseMoney(text: string): number | null {
  const cleaned = text.replace(/[$,\s]/g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned) && !/^-?\.\d{1,2}$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

/** Cents → "2.49" for a price box. */
export function moneyInput(cents: number | null): string {
  return cents == null ? "" : (cents / 100).toFixed(2);
}

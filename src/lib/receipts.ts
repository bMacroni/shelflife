// Saved receipts: what was bought, where, for how much. Every query is scoped to the household.

import { randomUUID } from "node:crypto";
import { batch, query, queryOne, transaction } from "./db";
import { resolveItems } from "./items";
import { normalizeName } from "./normalize";
import { lastPricesStatement, toPriceBook, type PriceBook, type PriceRow } from "./prices";
import type { ReadReceipt } from "./receipt-read";

export type Receipt = {
  id: string;
  store_id: string | null;
  store_name: string | null;
  purchased_on: string;
  total_cents: number | null;
  tax_cents: number | null;
  reviewed: boolean;
};

export type ReceiptLine = {
  id: string;
  position: number;
  text: string;
  price_cents: number;
  count: number;
  name: string | null;
  item_id: string | null;
};

export type ReceiptSummary = Receipt & { lines: number; lines_cents: number };

/** Item names to match receipt lines against: this week's list first, then the rest of the household's items. */
export async function itemNamesForMatching(householdId: string, week: string): Promise<string[]> {
  const rows = await query<{ name: string }>(
    `select i.name from item i
     left join list_item li on li.item_id = i.id
       and li.list_id = (select id from grocery_list where household_id = $1 and week_start = $2)
     where i.household_id = $1
     order by (li.id is null), i.created_at desc
     limit 500`,
    [householdId, week],
  );
  return rows.map((r) => r.name);
}

/** Look up which line names are items the household already has. New names stay unmatched until the receipt is saved. */
async function existingItems(householdId: string, names: (string | null)[]): Promise<Map<string, string>> {
  const keys = [...new Set(names.filter((n): n is string => !!n).map(normalizeName).filter(Boolean))];
  if (keys.length === 0) return new Map();
  const rows = await query<{ id: string; normalized_name: string }>(
    "select id, normalized_name from item where household_id = $1 and normalized_name = any($2::text[])",
    [householdId, keys],
  );
  return new Map(rows.map((r) => [r.normalized_name, r.id]));
}

/** Save what was read off a receipt photo, and return the new receipt's id. */
export async function createReceipt(
  householdId: string,
  userId: string,
  storeId: string | null,
  date: string,
  read: ReadReceipt,
): Promise<string> {
  const id = randomUUID();
  const known = await existingItems(householdId, read.lines.map((l) => l.item));
  await transaction([
    {
      text: `insert into receipt (id, household_id, store_id, purchased_on, total_cents, tax_cents, created_by)
             select $1, $2, (select id from store where id = $3 and household_id = $2), $4, $5, $6, $7`,
      params: [id, householdId, storeId, date, read.total_cents, read.tax_cents, userId],
    },
    {
      text: `insert into receipt_line (receipt_id, position, text, price_cents, count, name, item_id)
             select $1, l.position, l.text, l.price_cents, l.count, l.name, l.item_id
             from unnest($2::smallint[], $3::text[], $4::int[], $5::smallint[], $6::text[], $7::uuid[])
               as l(position, text, price_cents, count, name, item_id)`,
      params: [
        id,
        read.lines.map((_, i) => i),
        read.lines.map((l) => l.text),
        read.lines.map((l) => l.price_cents),
        read.lines.map((l) => l.count),
        read.lines.map((l) => l.item),
        read.lines.map((l) => (l.item ? (known.get(normalizeName(l.item)) ?? null) : null)),
      ],
    },
  ]);
  return id;
}

export async function loadReceipt(householdId: string, id: string): Promise<{ receipt: Receipt; lines: ReceiptLine[] } | null> {
  const [receipts, lines] = await batch<[Receipt, ReceiptLine]>([
    {
      text: `select r.id, r.store_id, s.name as store_name, r.purchased_on::text as purchased_on,
                    r.total_cents, r.tax_cents, r.reviewed
             from receipt r left join store s on s.id = r.store_id
             where r.id = $1 and r.household_id = $2`,
      params: [id, householdId],
    },
    {
      text: `select l.id, l.position, l.text, l.price_cents, l.count, l.name, l.item_id
             from receipt_line l join receipt r on r.id = l.receipt_id
             where l.receipt_id = $1 and r.household_id = $2 order by l.position`,
      params: [id, householdId],
    },
  ]);
  return receipts[0] ? { receipt: receipts[0], lines } : null;
}

export type EditedLine = { text: string; name: string; price_cents: number; count: number };

/**
 * Save someone's checked version of a receipt. Line names become household items (new ones are placed
 * like any new grocery item), and a blank name means the line isn't tracked.
 */
export async function saveReceipt(
  householdId: string,
  id: string,
  fields: { storeId: string | null; date: string; totalCents: number | null; lines: EditedLine[] },
): Promise<boolean> {
  const owned = await queryOne<{ id: string }>("select id from receipt where id = $1 and household_id = $2", [id, householdId]);
  if (!owned) return false;
  const keys = fields.lines.map((l) => (l.name.trim() ? normalizeName(l.name) : ""));
  const items = await resolveItems(householdId, keys);
  await transaction([
    {
      text: `update receipt set store_id = (select id from store where id = $3 and household_id = $2),
                    purchased_on = $4, total_cents = $5, reviewed = true
             where id = $1 and household_id = $2`,
      params: [id, householdId, fields.storeId, fields.date, fields.totalCents],
    },
    { text: "delete from receipt_line where receipt_id = $1", params: [id] },
    {
      text: `insert into receipt_line (receipt_id, position, text, price_cents, count, name, item_id)
             select $1, l.position, l.text, l.price_cents, l.count, nullif(l.name, ''), l.item_id
             from unnest($2::smallint[], $3::text[], $4::int[], $5::smallint[], $6::text[], $7::uuid[])
               as l(position, text, price_cents, count, name, item_id)`,
      params: [
        id,
        fields.lines.map((_, i) => i),
        fields.lines.map((l) => l.text),
        fields.lines.map((l) => l.price_cents),
        fields.lines.map((l) => l.count),
        fields.lines.map((l, i) => (keys[i] ? (items.get(keys[i])?.name ?? l.name.trim()) : "")),
        fields.lines.map((_, i) => (keys[i] ? (items.get(keys[i])?.id ?? null) : null)),
      ],
    },
  ]);
  return true;
}

export async function deleteReceipt(householdId: string, id: string) {
  await query("delete from receipt where id = $1 and household_id = $2", [id, householdId]);
}

/** The household's receipts, newest first, with their line totals. */
export async function listReceipts(householdId: string, limit = 40): Promise<ReceiptSummary[]> {
  return query<ReceiptSummary>(
    `select r.id, r.store_id, s.name as store_name, r.purchased_on::text as purchased_on, r.total_cents, r.tax_cents,
            r.reviewed, count(l.id)::int as lines, coalesce(sum(l.price_cents), 0)::int as lines_cents
     from receipt r
     left join store s on s.id = r.store_id
     left join receipt_line l on l.receipt_id = r.id
     where r.household_id = $1
     group by r.id, s.name
     order by r.purchased_on desc, r.created_at desc
     limit $2`,
    [householdId, limit],
  );
}

/** A receipt's total: the printed one, or the lines added up when the total couldn't be read. */
export function receiptTotal(r: Pick<ReceiptSummary, "total_cents" | "tax_cents" | "lines_cents">): number {
  return r.total_cents ?? r.lines_cents + (r.tax_cents ?? 0);
}

/** The newest price of every item at every store. */
export async function loadPriceBook(householdId: string): Promise<PriceBook> {
  const s = lastPricesStatement(householdId);
  return toPriceBook(await query<PriceRow>(s.text, s.params));
}

/** Every priced item with its name, for the price check page. */
export async function loadPricedItems(householdId: string): Promise<{ book: PriceBook; names: { id: string; name: string }[] }> {
  const s = lastPricesStatement(householdId);
  const [rows, names] = await batch<[PriceRow, { id: string; name: string }]>([
    s,
    {
      text: `select distinct i.id, i.name from item i
             join receipt_line l on l.item_id = i.id join receipt r on r.id = l.receipt_id
             where i.household_id = $1 and r.household_id = $1
             order by i.name`,
      params: [householdId],
    },
  ]);
  return { book: toPriceBook(rows), names };
}

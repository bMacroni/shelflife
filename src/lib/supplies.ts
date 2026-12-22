// Household supplies: diapers, wipes, toilet paper and the like. Bought when they run low, not every week.
// An item is a supply when item.household_supply is on. How long it lasts is learned from the weeks it
// was checked off on the list, so there's no separate purchase log to keep in step.

import { batch, query } from "./db";
import { ensureList } from "./list";
import { shouldSuggest, supplyPace, type SupplyPace } from "./supply-pace";
import type { Item } from "./types";

export type SupplyRow = {
  item: Pick<Item, "id" | "name" | "normalized_name" | "store_id" | "section_id">;
  pace: SupplyPace;
  snoozedUntil: string | null;
  /** This week's line, if it's on the current list in any form. */
  line: { checked: boolean; have_it: boolean } | null;
  /** Due and worth suggesting on this week's list. */
  suggest: boolean;
};

type ItemRow = Pick<Item, "id" | "name" | "normalized_name" | "store_id" | "section_id"> & { snoozed_until: string | null };

/** Every supply with its learned pace and its place on the given week's list. One trip to the database. */
export async function listSupplies(householdId: string, listWeek: string): Promise<SupplyRow[]> {
  const [items, bought, lines] = await batch<[ItemRow, { item_id: string; week_start: string }, { item_id: string; checked: boolean; have_it: boolean }]>([
    {
      text: `select id, name, normalized_name, store_id, section_id, supply_snoozed_until::text as snoozed_until
             from item where household_id = $1 and household_supply order by name`,
      params: [householdId],
    },
    {
      text: `select li.item_id, g.week_start::text as week_start
             from list_item li
             join grocery_list g on g.id = li.list_id
             join item i on i.id = li.item_id
             where g.household_id = $1 and i.household_supply and li.checked and g.week_start <= $2
             group by li.item_id, g.week_start`,
      params: [householdId, listWeek],
    },
    {
      text: `select li.item_id, li.checked, li.have_it
             from list_item li join grocery_list g on g.id = li.list_id
             where g.household_id = $1 and g.week_start = $2`,
      params: [householdId, listWeek],
    },
  ]);
  const weeksByItem = new Map<string, string[]>();
  for (const b of bought) weeksByItem.set(b.item_id, [...(weeksByItem.get(b.item_id) ?? []), b.week_start]);
  const lineByItem = new Map(lines.map((l) => [l.item_id, { checked: l.checked, have_it: l.have_it }]));

  return items.map(({ snoozed_until, ...item }) => {
    const pace = supplyPace(weeksByItem.get(item.id) ?? [], listWeek);
    const line = lineByItem.get(item.id) ?? null;
    return {
      item,
      pace,
      snoozedUntil: snoozed_until,
      line,
      suggest: shouldSuggest(pace, line !== null, snoozed_until, listWeek),
    };
  });
}

/** Turn an item into a household supply (or back into an ordinary item). */
export async function setSupply(householdId: string, itemId: string, on: boolean) {
  await query(
    `update item set household_supply = $3, supply_snoozed_until = null where id = $2 and household_id = $1`,
    [householdId, itemId, on],
  );
}

/** "Not yet": hide the suggestion until the given list week. */
export async function snoozeSupply(householdId: string, itemId: string, untilWeek: string) {
  await query(
    `update item set supply_snoozed_until = $3 where id = $2 and household_id = $1 and household_supply`,
    [householdId, itemId, untilWeek],
  );
}

/**
 * "Running low" (or "Add" on a suggestion): put the supply on that week's list as a one-off.
 * If it's already there but marked "have it", it comes back as needed. Clears any "not yet".
 */
export async function addSupplyToList(householdId: string, listWeek: string, itemId: string) {
  const list = await ensureList(householdId, listWeek);
  await batch([
    {
      text: `insert into list_item (list_id, item_id, store_id, section_id, origin)
             select $1, i.id, i.store_id, i.section_id, 'one_off' from item i where i.id = $2 and i.household_id = $3
             on conflict (list_id, item_id) do update set have_it = false, updated_at = now()`,
      params: [list.id, itemId, householdId],
    },
    { text: "update item set supply_snoozed_until = null where id = $1 and household_id = $2", params: [itemId, householdId] },
  ]);
}

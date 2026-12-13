// Weekly staples: things on every list without retyping.

import { query } from "./db";
import type { Item, Staple } from "./types";

export type StapleRow = Staple & { item: Pick<Item, "id" | "name" | "store_id" | "section_id"> };

export async function listStaples(householdId: string): Promise<StapleRow[]> {
  const rows = await query<Staple & { item_name: string; item_store: string | null; item_section: string | null }>(
    `select s.id, s.household_id, s.item_id, s.quantity, s.unit, s.active, s.paused_until::text as paused_until,
            s.every_n_weeks, s.start_week::text as start_week,
            i.name as item_name, i.store_id as item_store, i.section_id as item_section
     from staple s join item i on i.id = s.item_id
     where s.household_id = $1 order by i.name`,
    [householdId],
  );
  return rows.map(({ item_name, item_store, item_section, ...s }) => ({
    ...s,
    item: { id: s.item_id, name: item_name, store_id: item_store, section_id: item_section },
  }));
}

export async function upsertStaple(
  householdId: string,
  itemId: string,
  quantity: number | null,
  unit: string | null,
  startWeek: string,
  everyNWeeks = 1,
) {
  await query(
    `insert into staple (household_id, item_id, quantity, unit, active, start_week, every_n_weeks)
     values ($1, $2, $3, $4, true, $5, $6)
     on conflict (household_id, item_id) do update
       set quantity = excluded.quantity, unit = excluded.unit, active = true,
           every_n_weeks = excluded.every_n_weeks, start_week = excluded.start_week`,
    [householdId, itemId, quantity, unit, startWeek, everyNWeeks],
  );
}

/** Every week, or every other week starting from a given list week. */
export async function setStapleFrequency(householdId: string, id: string, everyNWeeks: number, startWeek: string) {
  await query("update staple set every_n_weeks = $3, start_week = $4 where id = $1 and household_id = $2", [
    id,
    householdId,
    everyNWeeks,
    startWeek,
  ]);
}

/** Pause until turned back on, or turn back on (which also clears any pause date). */
export async function setStapleActive(householdId: string, id: string, active: boolean) {
  await query(
    `update staple set active = $3, paused_until = case when $3 then null else paused_until end
     where id = $1 and household_id = $2`,
    [id, householdId, active],
  );
}

/** Keep a staple off the lists until a date, for example during a trip. It comes back on its own. */
export async function pauseStapleUntil(householdId: string, id: string, until: string) {
  await query("update staple set active = true, paused_until = $3 where id = $1 and household_id = $2", [
    id,
    householdId,
    until,
  ]);
}

export async function removeStaple(householdId: string, id: string) {
  await query("delete from staple where id = $1 and household_id = $2", [id, householdId]);
}

export async function skippedItemIds(listId: string): Promise<Set<string>> {
  const rows = await query<{ item_id: string }>("select item_id from list_item where list_id = $1 and have_it", [listId]);
  return new Set(rows.map((r) => r.item_id));
}

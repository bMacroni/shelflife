// Find or create household items, placing each new one in a store and section.
// Order: household item memory, starter catalog, AI guess, then Unsorted.

import { catalogSection } from "./catalog";
import { displayName } from "./normalize";
import { guessPlacements } from "./ai";
import { query } from "./db";
import type { Item, Section, Store } from "./types";

export async function resolveItems(householdId: string, normalizedNames: string[]): Promise<Map<string, Item>> {
  const names = [...new Set(normalizedNames.filter(Boolean))];
  const result = new Map<string, Item>();
  if (names.length === 0) return result;

  const selectItems = (ns: string[]) =>
    query<Item>("select * from item where household_id = $1 and normalized_name = any($2::text[])", [householdId, ns]);

  for (const item of await selectItems(names)) result.set(item.normalized_name, item);
  const missing = names.filter((n) => !result.has(n));
  if (missing.length === 0) return result;

  const [stores, sections] = await Promise.all([
    query<Store>("select * from store where household_id = $1", [householdId]),
    query<Section>("select * from section where household_id = $1", [householdId]),
  ]);
  const storeByName = new Map(stores.map((s) => [s.name, s.id]));
  const sectionByName = new Map(sections.map((s) => [s.name, s.id]));
  const either = stores.find((s) => s.is_either)?.id ?? null;

  const fromCatalog = new Map<string, string>();
  for (const name of missing) {
    const section = catalogSection(name);
    if (section) fromCatalog.set(name, section);
  }
  const guesses = await guessPlacements(
    missing.filter((n) => !fromCatalog.has(n)),
    [...sectionByName.keys()],
    [...storeByName.keys()],
  );

  const rows = missing.map((name) => {
    const catalog = fromCatalog.get(name);
    const guess = guesses[name];
    if (catalog) return [name, either, sectionByName.get(catalog) ?? null, "catalog", true] as const;
    if (guess) {
      return [name, storeByName.get(guess.store) ?? either, sectionByName.get(guess.section) ?? null, "ai", false] as const;
    }
    return [name, null, null, "unsorted", false] as const;
  });

  // If another phone added the same item a moment ago, keep its placement.
  await query(
    `insert into item (household_id, name, normalized_name, store_id, section_id, source, confirmed)
     select $1, r.name, r.normalized_name, r.store_id, r.section_id, r.source, r.confirmed
     from unnest($2::text[], $3::text[], $4::uuid[], $5::uuid[], $6::text[], $7::boolean[])
       as r(name, normalized_name, store_id, section_id, source, confirmed)
     on conflict (household_id, normalized_name) do nothing`,
    [
      householdId,
      rows.map((r) => displayName(r[0])),
      rows.map((r) => r[0]),
      rows.map((r) => r[1]),
      rows.map((r) => r[2]),
      rows.map((r) => r[3]),
      rows.map((r) => r[4]),
    ],
  );
  for (const item of await selectItems(missing)) result.set(item.normalized_name, item);
  return result;
}

/** Save a store and section for an item, for every future list. */
export async function rememberPlacement(householdId: string, itemId: string, storeId: string, sectionId: string) {
  await query(
    `update item set store_id = $3, section_id = $4, source = 'memory', confirmed = true
     where id = $2 and household_id = $1
       and exists (select 1 from store where id = $3 and household_id = $1)
       and exists (select 1 from section where id = $4 and household_id = $1)`,
    [householdId, itemId, storeId, sectionId],
  );
}

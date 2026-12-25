// Load and rebuild a week's grocery list.

import { batch, query, queryOne, transaction, type Statement } from "./db";
import { layoutStatements, type Layout } from "./household";
import { buildDesiredLines, planListChanges, type ExistingLine, type PlanStaple } from "./list-builder";
import { lastPricesStatement, toPriceBook, type PriceBook, type PriceRow } from "./prices";
import { addDays } from "./week";
import type { GroceryList, Item, ListItem, PlannedMeal } from "./types";

/** The week's list, started if it doesn't exist yet. One trip to the database. */
export async function ensureList(householdId: string, week: string): Promise<GroceryList> {
  const list = await queryOne<GroceryList>(
    `with made as (
       insert into grocery_list (household_id, week_start) values ($1, $2)
       on conflict (household_id, week_start) do nothing
       returning id, household_id, week_start::text as week_start
     )
     select * from made
     union all
     select id, household_id, week_start::text from grocery_list where household_id = $1 and week_start = $2
     limit 1`,
    [householdId, week],
  );
  if (!list) throw new Error("Could not start this week's list.");
  return list;
}

/** The list, but only if it belongs to this household. */
export async function getList(householdId: string, listId: string): Promise<GroceryList | null> {
  return queryOne<GroceryList>(
    "select id, household_id, week_start::text as week_start from grocery_list where id = $1 and household_id = $2",
    [listId, householdId],
  );
}

export type WeekMeal = PlannedMeal & {
  recipe: { id: string; title: string; servings: number | null; image_url: string | null } | null;
};

type WeekMealRow = PlannedMeal & { r_id: string | null; r_title: string | null; r_servings: number | null; r_image: string | null };

function weekMealsStatement(householdId: string, week: string): Statement {
  return {
    text: `select m.id, m.household_id, m.date::text as date, m.recipe_id, m.free_text, m.servings,
                  r.id as r_id, r.title as r_title, r.servings as r_servings, r.image_url as r_image
           from planned_meal m left join recipe r on r.id = m.recipe_id
           where m.household_id = $1 and m.date between $2 and $3
           order by m.date, m.position, m.id`,
    params: [householdId, week, addDays(week, 6)],
  };
}

function toWeekMeals(rows: WeekMealRow[]): WeekMeal[] {
  return rows.map(({ r_id, r_title, r_servings, r_image, ...m }) => ({
    ...m,
    recipe: r_id ? { id: r_id, title: r_title ?? "", servings: r_servings, image_url: r_image } : null,
  }));
}

export async function loadWeekMeals(householdId: string, week: string): Promise<WeekMeal[]> {
  const s = weekMealsStatement(householdId, week);
  return toWeekMeals(await query<WeekMealRow>(s.text, s.params));
}

/**
 * Bring last week's one-off items that nobody checked off (or marked "have it") onto this list.
 * Only run for the current list week, so looking ahead at next week doesn't pull items early.
 * A carried line is a normal one-off line here: checking it or marking "have it" sticks, and
 * "on conflict do nothing" means a line already on this list is never brought back or doubled.
 */
function carryForwardStatement(householdId: string, list: GroceryList): Statement {
  return {
    text: `insert into list_item (list_id, item_id, store_id, section_id, quantity_text, origin)
           select $1, li.item_id, li.store_id, li.section_id, li.quantity_text, 'one_off'
           from list_item li join grocery_list g on g.id = li.list_id
           where g.household_id = $2 and g.week_start = $3::date - 7
             and li.origin = 'one_off' and not li.checked and not li.have_it
           on conflict (list_id, item_id) do nothing`,
    params: [list.id, householdId, list.week_start],
  };
}

export async function carryForwardOneOffs(householdId: string, list: GroceryList) {
  const s = carryForwardStatement(householdId, list);
  await query(s.text, s.params);
}

function carriedStatement(householdId: string, list: GroceryList): Statement {
  return {
    text: `select li.item_id from list_item li join grocery_list g on g.id = li.list_id
           where g.household_id = $1 and g.week_start = $2::date - 7
             and li.origin = 'one_off' and not li.checked and not li.have_it`,
    params: [householdId, list.week_start],
  };
}

/** Item ids of last week's one-offs still open, to label carried lines "from last week". */
export async function carriedItemIds(householdId: string, list: GroceryList): Promise<Set<string>> {
  const s = carriedStatement(householdId, list);
  const rows = await query<{ item_id: string }>(s.text, s.params);
  return new Set(rows.map((r) => r.item_id));
}

/**
 * Recompute recipe and staple lines for the week. Check-offs and "have it" marks survive.
 * Two trips to the database at most: one to read everything (after carrying last week's one-offs over,
 * if asked), and one to save the changes when there are any. Returns the week's meals it read.
 */
export async function rebuildList(householdId: string, list: GroceryList, opts: { carryForward?: boolean } = {}): Promise<WeekMeal[]> {
  const reads: Statement[] = [
    weekMealsStatement(householdId, list.week_start),
    {
      text: `select i.recipe_id, i.item_id, i.quantity, i.unit
             from recipe_ingredient i
             -- Each recipe's ingredients once, even when it's planned more than once this week.
             where i.recipe_id in (select m.recipe_id from planned_meal m
                                   where m.household_id = $1 and m.date between $2 and $3)
               and not i.skip`,
      params: [householdId, list.week_start, addDays(list.week_start, 6)],
    },
    {
      text: `select item_id, quantity, unit, active, paused_until::text as paused_until, every_n_weeks,
                    start_week::text as start_week
             from staple where household_id = $1`,
      params: [householdId],
    },
    { text: "select id, item_id, origin, quantity_text, sources from list_item where list_id = $1", params: [list.id] },
  ];
  type Ingredient = { recipe_id: string; item_id: string | null; quantity: number | null; unit: string | null };
  // The carry-over runs first in the same trip, so the lines read below already include it.
  const results = await transaction(opts.carryForward ? [carryForwardStatement(householdId, list), ...reads] : reads);
  const [mealRows, ingredients, staples, existing] = results.slice(opts.carryForward ? 1 : 0) as [
    WeekMealRow[],
    Ingredient[],
    PlanStaple[],
    ExistingLine[],
  ];
  const meals = toWeekMeals(mealRows);

  const byRecipe = new Map<string, Ingredient[]>();
  for (const ing of ingredients) byRecipe.set(ing.recipe_id, [...(byRecipe.get(ing.recipe_id) ?? []), ing]);

  const desired = buildDesiredLines(
    meals.map((m) => ({
      id: m.id,
      servings: m.servings,
      recipe: m.recipe ? { servings: m.recipe.servings, ingredients: byRecipe.get(m.recipe.id) ?? [] } : null,
    })),
    staples,
    list.week_start,
  );
  const changes = planListChanges(existing, desired);

  const writes: Statement[] = [];
  if (changes.deletes.length) {
    writes.push({ text: "delete from list_item where list_id = $1 and id = any($2::uuid[])", params: [list.id, changes.deletes] });
  }
  if (changes.updates.length) {
    writes.push({
      text: `update list_item li
             set origin = u.origin, quantity_text = u.quantity_text, sources = u.sources::jsonb, updated_at = now()
             from unnest($2::uuid[], $3::text[], $4::text[], $5::text[]) as u(id, origin, quantity_text, sources)
             where li.id = u.id and li.list_id = $1`,
      params: [
        list.id,
        changes.updates.map((u) => u.id),
        changes.updates.map((u) => u.origin),
        changes.updates.map((u) => u.quantity_text),
        changes.updates.map((u) => JSON.stringify(u.sources)),
      ],
    });
  }
  if (changes.inserts.length) {
    writes.push({
      text: `insert into list_item (list_id, item_id, store_id, section_id, quantity_text, origin, sources)
             select $1, i.id, i.store_id, i.section_id, d.quantity_text, d.origin, d.sources::jsonb
             from unnest($2::uuid[], $3::text[], $4::text[], $5::text[]) as d(item_id, quantity_text, origin, sources)
             join item i on i.id = d.item_id and i.household_id = $6
             on conflict (list_id, item_id) do nothing`,
      params: [
        list.id,
        changes.inserts.map((d) => d.item_id),
        changes.inserts.map((d) => d.quantity_text),
        changes.inserts.map((d) => d.origin),
        changes.inserts.map((d) => JSON.stringify(d.sources)),
        householdId,
      ],
    });
  }
  if (writes.length) await transaction(writes);
  return meals;
}

export type ListLine = ListItem & {
  item: Pick<Item, "id" | "name" | "confirmed" | "source">;
  from_last_week?: boolean; // a one-off brought over from last week's list
};

type LineRow = ListItem & { item_name: string; item_confirmed: boolean; item_source: Item["source"] };

function linesStatement(listId: string): Statement {
  return {
    text: `select li.*, i.name as item_name, i.confirmed as item_confirmed, i.source as item_source
           from list_item li join item i on i.id = li.item_id
           where li.list_id = $1 order by i.name`,
    params: [listId],
  };
}

function toLines(rows: LineRow[]): ListLine[] {
  return rows.map(({ item_name, item_confirmed, item_source, ...li }) => ({
    ...li,
    item: { id: li.item_id, name: item_name, confirmed: item_confirmed, source: item_source },
  }));
}

export async function loadListLines(listId: string): Promise<ListLine[]> {
  const s = linesStatement(listId);
  return toLines(await query<LineRow>(s.text, s.params));
}

function versionStatement(listId: string): Statement {
  return {
    text: "select count(*)::text || '-' || coalesce(max(updated_at)::text, '') as v from list_item where list_id = $1",
    params: [listId],
  };
}

/** A short fingerprint that changes whenever any line changes, so phones know when to refresh. */
export async function listVersion(listId: string): Promise<string> {
  const s = versionStatement(listId);
  const row = await queryOne<{ v: string }>(s.text, s.params);
  return row?.v ?? "";
}

/**
 * Everything the List tab shows, in one trip: the fingerprint, the lines, the store layout and which
 * one-offs came from last week. The fingerprint comes first in the same snapshot, so the lines always
 * match it and a change made by the other phone in between is picked up right away.
 */
export async function loadListScreen(householdId: string, list: GroceryList): Promise<{
  version: string;
  lines: ListLine[];
  layout: Layout;
  carried: Set<string>;
  prices: PriceBook;
}> {
  const [version, lines, stores, sections, order, carried, prices] = await batch<
    [{ v: string }, LineRow, Layout["stores"][number], Layout["sections"][number], Layout["order"][number], { item_id: string }, PriceRow]
  >([
    versionStatement(list.id),
    linesStatement(list.id),
    ...layoutStatements(householdId),
    carriedStatement(householdId, list),
    lastPricesStatement(householdId),
  ]);
  return {
    version: version[0]?.v ?? "",
    lines: toLines(lines),
    layout: { stores, sections, order },
    carried: new Set(carried.map((r) => r.item_id)),
    prices: toPriceBook(prices),
  };
}

/**
 * The list's fingerprint in one round trip, checking the session and household on the way.
 * Phones ask for this every couple of seconds while the list is open, so it stays a single small query.
 * Returns null when the session is gone or the list isn't this household's.
 */
export async function listVersionForSession(sessionHash: string, listId: string): Promise<string | null> {
  const row = await queryOne<{ v: string }>(
    `select (select count(*)::text || '-' || coalesce(max(li.updated_at)::text, '') from list_item li where li.list_id = g.id) as v
     from session s
     join member m on m.user_id = s.user_id
     join grocery_list g on g.household_id = m.household_id
     where s.token_hash = $1 and s.expires_at > now() and g.id = $2`,
    [sessionHash, listId],
  );
  return row?.v ?? null;
}

export async function planVersion(householdId: string): Promise<string> {
  const row = await queryOne<{ v: string }>(
    "select count(*)::text || '-' || coalesce(max(updated_at)::text, '') as v from planned_meal where household_id = $1",
    [householdId],
  );
  return row?.v ?? "";
}

/** The plan's fingerprint in one round trip, checking the session on the way. Null when signed out. */
export async function planVersionForSession(sessionHash: string): Promise<string | null> {
  const row = await queryOne<{ v: string }>(
    `select (select count(*)::text || '-' || coalesce(max(p.updated_at)::text, '') from planned_meal p
             where p.household_id = m.household_id) as v
     from session s join member m on m.user_id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [sessionHash],
  );
  return row?.v ?? null;
}

// Changes to single lines. Each one checks that the line belongs to the household.

const OWNED_LINE = `id = $2 and list_id in (select id from grocery_list where household_id = $1)`;

export async function setLineChecked(householdId: string, lineId: string, checked: boolean, userId: string) {
  await query(
    `update list_item set checked = $3, checked_by = case when $3 then $4::uuid else null end, updated_at = now()
     where ${OWNED_LINE}`,
    [householdId, lineId, checked, userId],
  );
}

/**
 * Saves a batch of check-offs in one query, checking the session and household on the way.
 * Returns false when the session is gone. Lines on other households' lists are skipped.
 */
export async function saveChecksForSession(sessionHash: string, changes: { lineId: string; checked: boolean }[]): Promise<boolean> {
  const rows = await query<{ ok: boolean }>(
    `with who as (
       select m.user_id, m.household_id from session s join member m on m.user_id = s.user_id
       where s.token_hash = $1 and s.expires_at > now()
     ), changed as (
       update list_item li
          set checked = c.checked,
              checked_by = case when c.checked then who.user_id else null end,
              updated_at = now()
         from who, unnest($2::uuid[], $3::boolean[]) as c(id, checked), grocery_list g
        where li.id = c.id and g.id = li.list_id and g.household_id = who.household_id
       returning li.id
     )
     select exists (select 1 from who) as ok, (select count(*) from changed) as n`,
    [sessionHash, changes.map((c) => c.lineId), changes.map((c) => c.checked)],
  );
  return rows[0]?.ok ?? false;
}

export async function setLineHaveIt(householdId: string, lineId: string, haveIt: boolean) {
  await query(`update list_item set have_it = $3, updated_at = now() where ${OWNED_LINE}`, [householdId, lineId, haveIt]);
}

/** Moves a line to another store on this list only (for example, out of stock). */
export async function moveLine(householdId: string, lineId: string, storeId: string) {
  await query(
    `update list_item set store_id = $3, updated_at = now()
     where ${OWNED_LINE} and exists (select 1 from store where id = $3 and household_id = $1)`,
    [householdId, lineId, storeId],
  );
}

/** Fixes a line's store and section on this list. Returns the item id so the caller can remember it. */
export async function placeLine(householdId: string, lineId: string, storeId: string, sectionId: string) {
  const row = await queryOne<{ item_id: string }>(
    `update list_item set store_id = $3, section_id = $4, updated_at = now()
     where ${OWNED_LINE}
       and exists (select 1 from store where id = $3 and household_id = $1)
       and exists (select 1 from section where id = $4 and household_id = $1)
     returning item_id`,
    [householdId, lineId, storeId, sectionId],
  );
  return row?.item_id ?? null;
}

export async function addOneOffLine(
  householdId: string,
  week: string,
  item: Pick<Item, "id" | "store_id" | "section_id">,
  quantityText: string,
) {
  const list = await ensureList(householdId, week);
  await query(
    `insert into list_item (list_id, item_id, store_id, section_id, quantity_text, origin)
     values ($1, $2, $3, $4, $5, 'one_off') on conflict (list_id, item_id) do update set have_it = false, updated_at = now()`,
    [list.id, item.id, item.store_id, item.section_id, quantityText],
  );
}

/** Skip (or un-skip) a staple on one week's list. Adds the line already skipped if the list hasn't been built yet. */
export async function skipStapleForWeek(householdId: string, week: string, itemId: string, skip: boolean) {
  const list = await ensureList(householdId, week);
  await query(
    `insert into list_item (list_id, item_id, store_id, section_id, origin, have_it)
     select $1, i.id, i.store_id, i.section_id, 'staple', $3 from item i where i.id = $2 and i.household_id = $4
     on conflict (list_id, item_id) do update set have_it = $3, updated_at = now()`,
    [list.id, itemId, skip, householdId],
  );
}

/**
 * Remove a line from the list for good, so a rebuild doesn't bring it back.
 * One-off: just the line. Staple: the line and the staple. Recipe: the line, and that item's
 * ingredient lines in the recipes planned this week (for junk like "Add to Google favorite").
 * A recipe item that is also a staple comes back as a staple line; remove that from Staples.
 */
export async function removeLine(householdId: string, lineId: string) {
  const line = await queryOne<{ id: string; list_id: string; item_id: string; origin: ListItem["origin"]; week_start: string }>(
    `select li.id, li.list_id, li.item_id, li.origin, g.week_start::text as week_start
     from list_item li join grocery_list g on g.id = li.list_id
     where li.id = $2 and g.household_id = $1`,
    [householdId, lineId],
  );
  if (!line) return;
  if (line.origin === "staple") {
    await query("delete from staple where household_id = $1 and item_id = $2", [householdId, line.item_id]);
  }
  if (line.origin === "recipe") await query(
    `delete from recipe_ingredient ri
     using planned_meal m, recipe r
     where ri.recipe_id = m.recipe_id and r.id = m.recipe_id and r.household_id = $1
       and m.household_id = $1 and m.date between $2 and $3 and ri.item_id = $4`,
    [householdId, line.week_start, addDays(line.week_start, 6), line.item_id],
  );
  await query("delete from list_item where id = $1 and list_id = $2", [line.id, line.list_id]);
}

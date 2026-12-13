// The meal plan: one dinner per day.

import { query, queryOne, transaction } from "./db";

/** Plan a recipe or a typed meal for a day. The recipe must belong to the household. */
export async function setMeal(
  householdId: string,
  date: string,
  values: { recipe_id: string | null; free_text: string | null },
) {
  if (values.recipe_id) {
    const owned = await queryOne("select 1 from recipe where id = $1 and household_id = $2", [values.recipe_id, householdId]);
    if (!owned) throw new Error("Recipe not found");
  }
  await query(
    `insert into planned_meal (household_id, date, recipe_id, free_text) values ($1, $2, $3, $4)
     on conflict (household_id, date)
     do update set recipe_id = excluded.recipe_id, free_text = excluded.free_text,
                   -- servings belong to the recipe that was planned; a different meal starts at its own size
                   servings = case when planned_meal.recipe_id is not distinct from excluded.recipe_id
                                   then planned_meal.servings end,
                   updated_at = now()`,
    [householdId, date, values.recipe_id, values.free_text],
  );
}

/** How many servings to make on a day. The grocery list scales the recipe's amounts to match. Null means as written. */
export async function setServings(householdId: string, date: string, servings: number | null) {
  await query(
    `update planned_meal set servings = $3, updated_at = now()
     where household_id = $1 and date = $2 and recipe_id is not null`,
    [householdId, date, servings],
  );
}

export async function clearMeal(householdId: string, date: string) {
  await query("delete from planned_meal where household_id = $1 and date = $2", [householdId, date]);
}

/**
 * Move a day's meal to another day. If the other day already has a meal, the two swap.
 * A swap trades the two rows' meals rather than their dates, so the one-dinner-per-day rule never trips.
 */
export async function moveMeal(householdId: string, from: string, to: string) {
  if (from === to) return;
  const params = [householdId, from, to];
  await transaction([
    {
      // Both days planned: swap what's on them.
      text: `update planned_meal m
             set recipe_id = o.recipe_id, free_text = o.free_text, servings = o.servings, updated_at = now()
             from planned_meal o
             where m.household_id = $1 and o.household_id = $1 and m.date in ($2::date, $3::date)
               and o.date = case when m.date = $2::date then $3::date else $2::date end`,
      params,
    },
    {
      // Only the first day planned: move it.
      text: `update planned_meal set date = $3::date, updated_at = now()
             where household_id = $1 and date = $2::date
               and not exists (select 1 from planned_meal where household_id = $1 and date = $3::date)`,
      params,
    },
  ]);
}

/**
 * Copy one week's meals into another week, day for day (Sunday to Sunday).
 * Only empty days are filled, so nothing already planned is replaced. Returns how many meals were copied.
 */
export async function copyWeek(householdId: string, fromStart: string, toStart: string): Promise<number> {
  const rows = await query<{ id: string }>(
    `insert into planned_meal (household_id, date, recipe_id, free_text, servings)
     select household_id, date + ($3::date - $2::date), recipe_id, free_text, servings
     from planned_meal
     where household_id = $1 and date between $2::date and $2::date + 6
     on conflict (household_id, date) do nothing
     returning id`,
    [householdId, fromStart, toStart],
  );
  return rows.length;
}

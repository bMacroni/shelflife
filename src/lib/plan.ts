// The meal plan: one dinner per day.

import { query, queryOne } from "./db";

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
     do update set recipe_id = excluded.recipe_id, free_text = excluded.free_text, updated_at = now()`,
    [householdId, date, values.recipe_id, values.free_text],
  );
}

export async function clearMeal(householdId: string, date: string) {
  await query("delete from planned_meal where household_id = $1 and date = $2", [householdId, date]);
}

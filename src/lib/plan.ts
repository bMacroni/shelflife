// The meal plan. A day can hold several recipes or typed items (a main, a side, "Garlic bread"),
// kept in the order they were added. Every change works on one planned row by its id, so removing
// or moving one thing never touches the others on that day.

import { query, queryOne } from "./db";

/** The next free place at the end of a day, as SQL. $1 is the household; `date` is the date's placeholder. */
const NEXT_POSITION = (date: string) =>
  `(select coalesce(max(position) + 1, 0) from planned_meal where household_id = $1 and date = ${date})`;

/** Add a recipe or a typed meal to the end of a day. The recipe must belong to the household. */
export async function addMeal(
  householdId: string,
  date: string,
  values: { recipe_id: string | null; free_text: string | null },
) {
  if (values.recipe_id) {
    const owned = await queryOne("select 1 from recipe where id = $1 and household_id = $2", [values.recipe_id, householdId]);
    if (!owned) throw new Error("Recipe not found");
  }
  await query(
    `insert into planned_meal (household_id, date, recipe_id, free_text, position)
     values ($1, $2::date, $3, $4, ${NEXT_POSITION("$2::date")})`,
    [householdId, date, values.recipe_id, values.free_text],
  );
}

/** How many servings one planned recipe should make. The grocery list scales its amounts to match. Null means as written. */
export async function setServings(householdId: string, mealId: string, servings: number | null) {
  await query(
    `update planned_meal set servings = $3, updated_at = now()
     where household_id = $1 and id = $2 and recipe_id is not null`,
    [householdId, mealId, servings],
  );
}

/** Take one thing off a day. Anything else planned that day stays. */
export async function removeMeal(householdId: string, mealId: string) {
  await query("delete from planned_meal where household_id = $1 and id = $2", [householdId, mealId]);
}

/** Move one planned thing to the end of another day. What's already on that day stays there too. */
export async function moveMeal(householdId: string, mealId: string, to: string) {
  await query(
    `update planned_meal set date = $3::date, position = ${NEXT_POSITION("$3::date")}, updated_at = now()
     where household_id = $1 and id = $2 and date <> $3::date`,
    [householdId, mealId, to],
  );
}

/**
 * Copy one week's meals into another week, day for day (Sunday to Sunday), everything on each day.
 * Only days with nothing planned are filled, so nothing already planned is added to or replaced.
 * Returns how many meals were copied.
 */
export async function copyWeek(householdId: string, fromStart: string, toStart: string): Promise<number> {
  const rows = await query<{ id: string }>(
    `insert into planned_meal (household_id, date, recipe_id, free_text, servings, position)
     select m.household_id, m.date + ($3::date - $2::date), m.recipe_id, m.free_text, m.servings, m.position
     from planned_meal m
     where m.household_id = $1 and m.date between $2::date and $2::date + 6
       and not exists (
         select 1 from planned_meal t where t.household_id = $1 and t.date = m.date + ($3::date - $2::date)
       )
     returning id`,
    [householdId, fromStart, toStart],
  );
  return rows.length;
}

/** A planned row with its recipe's details, as the day screen shows it. */
export type DayMeal = {
  id: string;
  free_text: string | null;
  title: string | null;
  recipe_id: string | null;
  servings: number | null;
  makes: number | null;
};

/** Everything planned on one day, in order. */
export async function loadDayMeals(householdId: string, date: string): Promise<DayMeal[]> {
  return query<DayMeal>(
    `select m.id, m.free_text, r.title, r.id as recipe_id, m.servings, r.servings as makes
     from planned_meal m left join recipe r on r.id = m.recipe_id
     where m.household_id = $1 and m.date = $2
     order by m.position, m.id`,
    [householdId, date],
  );
}

// Week templates: a named week of meals, Sunday to Saturday, kept apart from the real plan.
// Loading one copies its meals into a real week; changing the template later never touches a week
// it was loaded into. Days are 0 (Sunday) to 6 (Saturday), like the week itself.

import { query, queryOne, transaction } from "./db";
import { formatShortDate } from "./week";

export type Template = {
  id: string;
  name: string;
  meals: number;
  /** The days that have something, once each. */
  days: number[];
  /** One day per meal, so a day with two meals is listed twice. */
  mealDays: number[];
};

export type TemplateMeal = {
  id: string;
  day: number;
  recipe_id: string | null;
  free_text: string | null;
  title: string | null;
  servings: number | null;
};

const MAX_NAME = 60;

/** A tidy name: trimmed, one line, not too long. Falls back when empty. */
export function cleanTemplateName(raw: unknown, fallback: string): string {
  const name = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_NAME).trim();
  return name || fallback;
}

/** The name a saved week gets when nobody types one. */
export function weekTemplateName(start: string): string {
  return `Week of ${formatShortDate(start)}`;
}

export function isTemplateDay(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 6 ? n : null;
}

/**
 * What loading a template would do to a week. "Fill" only uses days with nothing planned;
 * "replace" clears the week first and puts every template meal in.
 */
export function loadPreview(templateDays: number[], plannedDays: Iterable<number>) {
  const planned = new Set(plannedDays);
  const fillDays = [...new Set(templateDays.filter((d) => !planned.has(d)))].sort((a, b) => a - b);
  return {
    fill: templateDays.filter((d) => !planned.has(d)).length,
    fillDays,
    replace: templateDays.length,
    /** Days that have something planned now and would be cleared by Replace. */
    clears: [...planned].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b),
  };
}

export async function listTemplates(householdId: string): Promise<Template[]> {
  return query<Template>(
    `select t.id, t.name, count(m.id)::int as meals,
            coalesce(array_agg(distinct m.day) filter (where m.id is not null), '{}')::int[] as days,
            coalesce(array_agg(m.day order by m.day) filter (where m.id is not null), '{}')::int[] as "mealDays"
     from week_template t left join week_template_meal m on m.template_id = t.id
     where t.household_id = $1
     group by t.id
     order by t.updated_at desc, t.created_at desc`,
    [householdId],
  );
}

export async function getTemplate(householdId: string, id: string) {
  return queryOne<{ id: string; name: string }>("select id, name from week_template where id = $1 and household_id = $2", [
    id,
    householdId,
  ]);
}

/** A template's meals in day order, with recipe titles. */
export async function loadTemplateMeals(householdId: string, id: string): Promise<TemplateMeal[]> {
  return query<TemplateMeal>(
    `select m.id, m.day, m.recipe_id, m.free_text, r.title, m.servings
     from week_template_meal m
     join week_template t on t.id = m.template_id and t.household_id = $1
     left join recipe r on r.id = m.recipe_id
     where m.template_id = $2
     order by m.day, m.position, m.id`,
    [householdId, id],
  );
}

export async function createTemplate(householdId: string, name: string): Promise<string> {
  const row = await queryOne<{ id: string }>("insert into week_template (household_id, name) values ($1, $2) returning id", [
    householdId,
    name,
  ]);
  if (!row) throw new Error("Template not saved");
  return row.id;
}

export async function renameTemplate(householdId: string, id: string, name: string) {
  await query("update week_template set name = $3, updated_at = now() where id = $2 and household_id = $1", [
    householdId,
    id,
    name,
  ]);
}

export async function deleteTemplate(householdId: string, id: string) {
  await query("delete from week_template where id = $2 and household_id = $1", [householdId, id]);
}

const OWNED_TEMPLATE = "(select id from week_template where id = $2 and household_id = $1)";

/** Add a recipe or a typed meal to the end of one day of a template. */
export async function addTemplateMeal(
  householdId: string,
  templateId: string,
  day: number,
  values: { recipe_id: string | null; free_text: string | null },
) {
  if (values.recipe_id) {
    const owned = await queryOne("select 1 from recipe where id = $1 and household_id = $2", [values.recipe_id, householdId]);
    if (!owned) throw new Error("Recipe not found");
  }
  await transaction([
    {
      text: `insert into week_template_meal (template_id, day, recipe_id, free_text, position)
             select t.id, $3, $4, $5,
                    (select coalesce(max(position) + 1, 0) from week_template_meal where template_id = t.id and day = $3)
             from ${OWNED_TEMPLATE} t`,
      params: [householdId, templateId, day, values.recipe_id, values.free_text],
    },
    { text: "update week_template set updated_at = now() where id = $2 and household_id = $1", params: [householdId, templateId] },
  ]);
}

export async function removeTemplateMeal(householdId: string, templateId: string, mealId: string) {
  await query(`delete from week_template_meal where id = $3 and template_id in ${OWNED_TEMPLATE}`, [
    householdId,
    templateId,
    mealId,
  ]);
}

/** Move one template meal to the end of another day. */
export async function moveTemplateMeal(householdId: string, templateId: string, mealId: string, day: number) {
  await query(
    `update week_template_meal
     set day = $4, position = (select coalesce(max(position) + 1, 0) from week_template_meal where template_id = $2 and day = $4)
     where id = $3 and day <> $4 and template_id in ${OWNED_TEMPLATE}`,
    [householdId, templateId, mealId, day],
  );
}

/** Save everything planned in a real week (Sunday start) as a new template. Returns its id. */
export async function saveWeekAsTemplate(householdId: string, start: string, name: string): Promise<string> {
  const id = await createTemplate(householdId, name);
  await query(
    `insert into week_template_meal (template_id, day, recipe_id, free_text, servings, position)
     select $2, (m.date - $3::date), m.recipe_id, m.free_text, m.servings, m.position
     from planned_meal m
     where m.household_id = $1 and m.date between $3::date and $3::date + 6
       and (m.recipe_id is not null or m.free_text is not null)`,
    [householdId, id, start],
  );
  return id;
}

/**
 * Put a template's meals into a real week (Sunday start).
 * "fill": only days with nothing planned get meals; what's planned stays as it is.
 * "replace": the week is cleared first, then every template meal goes in.
 * Returns how many meals went in.
 */
export async function loadTemplateIntoWeek(
  householdId: string,
  templateId: string,
  start: string,
  mode: "fill" | "replace",
): Promise<number> {
  const insert = {
    text: `insert into planned_meal (household_id, date, recipe_id, free_text, servings, position)
           select $1, $3::date + m.day, m.recipe_id, m.free_text, m.servings, m.position
           from week_template_meal m join week_template t on t.id = m.template_id
           where t.id = $2 and t.household_id = $1
             ${mode === "fill" ? "and not exists (select 1 from planned_meal p where p.household_id = $1 and p.date = $3::date + m.day)" : ""}
           order by m.day, m.position
           returning id`,
    params: [householdId, templateId, start],
  };
  if (mode === "fill") {
    const rows = await query<{ id: string }>(insert.text, insert.params);
    return rows.length;
  }
  const results = (await transaction([
    {
      // Only clear the week when the template is really this household's.
      text: `delete from planned_meal
             where household_id = $1 and date between $3::date and $3::date + 6
               and exists (select 1 from week_template where id = $2 and household_id = $1)`,
      params: [householdId, templateId, start],
    },
    insert,
  ])) as unknown[][];
  return results[1]?.length ?? 0;
}

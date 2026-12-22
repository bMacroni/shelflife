// Saving and reading recipes.

import { randomUUID } from "node:crypto";
import { query, queryOne, transaction } from "./db";
import { parseIngredientLine } from "./ingredient-parser";
import { resolveItems } from "./items";
import type { Recipe, RecipeIngredient, RecipeStepRow } from "./types";

export type NewRecipe = {
  title: string;
  source_url: string | null;
  image_url: string | null;
  servings: number | null;
  prep_min: number | null;
  cook_min: number | null;
  steps: RecipeStepRow[];
  import_method: Recipe["import_method"];
  needs_review: boolean;
  zero_effort: boolean;
  kids_choice: boolean;
  ingredient_lines: string[];
};

export async function findRecipeByUrl(householdId: string, url: string): Promise<string | null> {
  const row = await queryOne<{ id: string }>("select id from recipe where household_id = $1 and source_url = $2", [
    householdId,
    url,
  ]);
  return row?.id ?? null;
}

/** Saves the recipe and its ingredients in one go. Each line is parsed and placed in a store and section. */
export async function saveRecipe(householdId: string, r: NewRecipe): Promise<string> {
  if (r.source_url) {
    const existing = await findRecipeByUrl(householdId, r.source_url);
    if (existing) {
      // Saving a link that's already saved: a Zero Effort tick still lands on the saved recipe.
      if (r.zero_effort) await setZeroEffort(householdId, existing, true);
      if (r.kids_choice) await setKidsChoice(householdId, existing, true);
      return existing;
    }
  }
  const id = randomUUID();
  await transaction([
    {
      text: `insert into recipe (id, household_id, title, source_url, image_url, servings, prep_min, cook_min, steps,
                                 import_method, needs_review, zero_effort, kids_choice)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13)`,
      params: [
        id, householdId, r.title, r.source_url, r.image_url, r.servings, r.prep_min, r.cook_min,
        JSON.stringify(r.steps), r.import_method, r.needs_review, r.zero_effort, r.kids_choice,
      ],
    },
    ...(await ingredientInserts(householdId, id, r.ingredient_lines)),
  ]);
  return id;
}

/** Parses each ingredient line, places it in a store and section, and returns the insert to run. */
async function ingredientInserts(householdId: string, recipeId: string, lines: string[], skipped: Set<string> = new Set()) {
  const parsed = lines.map(parseIngredientLine);
  if (parsed.length === 0) return [];
  const items = await resolveItems(householdId, parsed.map((p) => p.normalized_name));
  return [
    {
      text: `insert into recipe_ingredient (recipe_id, position, original_text, quantity, unit, item_id, note, skip)
             select $1, p.position, p.original_text, p.quantity, p.unit, p.item_id, p.note, p.skip
             from unnest($2::int[], $3::text[], $4::float8[], $5::text[], $6::uuid[], $7::text[], $8::bool[])
               as p(position, original_text, quantity, unit, item_id, note, skip)`,
      params: [
        recipeId,
        parsed.map((_, i) => i),
        parsed.map((p) => p.original_text),
        parsed.map((p) => p.quantity),
        parsed.map((p) => p.unit),
        parsed.map((p) => items.get(p.normalized_name)?.id ?? null),
        parsed.map((p) => p.note),
        parsed.map((p) => skipped.has(p.original_text)),
      ],
    },
  ];
}

export type RecipeEdit = {
  title: string;
  servings: number | null;
  steps: RecipeStepRow[];
  zero_effort: boolean;
  kids_choice: boolean;
  ingredient_lines: string[];
};

/**
 * Save changes made by hand (UC-03). The ingredient lines are read again from scratch, the same way an import reads
 * them. The link, photo and times stay as they were. Planned days keep the recipe, and the list picks up the change.
 */
export async function updateRecipe(householdId: string, id: string, r: RecipeEdit): Promise<boolean> {
  const owned = await queryOne("select 1 from recipe where id = $1 and household_id = $2", [id, householdId]);
  if (!owned) return false;
  // Lines turned off before the edit stay off when their text is unchanged.
  const skippedRows = await query<{ original_text: string }>(
    "select original_text from recipe_ingredient where recipe_id = $1 and skip",
    [id],
  );
  const skipped = new Set(skippedRows.map((r) => r.original_text));
  await transaction([
    {
      text: `update recipe set title = $3, servings = $4, steps = $5::jsonb, needs_review = $6, zero_effort = $7,
                 kids_choice = $8
             where id = $1 and household_id = $2`,
      params: [
        id, householdId, r.title, r.servings, JSON.stringify(r.steps), r.ingredient_lines.length === 0, r.zero_effort,
        r.kids_choice,
      ],
    },
    { text: "delete from recipe_ingredient where recipe_id = $1", params: [id] },
    ...(await ingredientInserts(householdId, id, r.ingredient_lines, skipped)),
  ]);
  // Planned days that use this recipe count as changed, so the other phone and the list refresh.
  await query("update planned_meal set updated_at = now() where household_id = $1 and recipe_id = $2", [householdId, id]);
  return true;
}

export type IngredientPlacement = {
  id: string;
  original_text: string;
  item_id: string | null;
  item_name: string | null;
  store_id: string | null;
  section_id: string | null;
};

/** Each ingredient of a recipe with the store and section its item is bought in. */
export async function ingredientPlacements(householdId: string, recipeId: string): Promise<IngredientPlacement[]> {
  return query<IngredientPlacement>(
    `select ri.id, ri.original_text, i.id as item_id, i.name as item_name, i.store_id, i.section_id
     from recipe_ingredient ri
     join recipe r on r.id = ri.recipe_id and r.household_id = $1
     left join item i on i.id = ri.item_id and i.household_id = $1
     where ri.recipe_id = $2
     order by ri.position`,
    [householdId, recipeId],
  );
}

export async function getRecipe(householdId: string, id: string) {
  const recipe = await queryOne<Recipe>("select * from recipe where id = $1 and household_id = $2", [id, householdId]);
  if (!recipe) return null;
  const ingredients = await query<RecipeIngredient>(
    "select * from recipe_ingredient where recipe_id = $1 order by position",
    [id],
  );
  return { ...recipe, ingredients };
}

/** Which group of recipes to show: everything, the favorites, the Zero Effort dinners or the kids' picks. */
export type RecipeGroup = "all" | "favorites" | "zero_effort" | "kids_choice";

export async function listRecipes(
  householdId: string,
  opts: { search?: string; group?: RecipeGroup; limit?: number } = {},
) {
  const group = opts.group ?? "all";
  return query<Pick<Recipe, "id" | "title" | "image_url" | "favorite" | "needs_review" | "zero_effort" | "kids_choice">>(
    `select id, title, image_url, favorite, needs_review, zero_effort, kids_choice from recipe
     where household_id = $1
       and ($2::text is null or title ilike '%' || $2 || '%')
       and (not $3 or favorite)
       and (not $4 or zero_effort)
       and (not $5 or kids_choice)
     order by favorite desc, created_at desc
     limit $6`,
    [
      householdId, opts.search?.trim() || null, group === "favorites", group === "zero_effort", group === "kids_choice",
      opts.limit ?? 500,
    ],
  );
}

export async function setFavorite(householdId: string, id: string, favorite: boolean) {
  await query("update recipe set favorite = $3 where id = $1 and household_id = $2", [id, householdId, favorite]);
}

/** Put a recipe in the Zero Effort group, or take it out. */
export async function setZeroEffort(householdId: string, id: string, zeroEffort: boolean) {
  await query("update recipe set zero_effort = $3 where id = $1 and household_id = $2", [id, householdId, zeroEffort]);
}

/** Put a recipe in the Kid's Choice group (the kids like it and eat it), or take it out. */
export async function setKidsChoice(householdId: string, id: string, kidsChoice: boolean) {
  await query("update recipe set kids_choice = $3 where id = $1 and household_id = $2", [id, householdId, kidsChoice]);
}

/** Deletes a recipe. Days that used it keep their slot as a typed meal. */
export async function deleteRecipe(householdId: string, id: string) {
  await transaction([
    {
      text: `update planned_meal m set free_text = r.title, updated_at = now() from recipe r
             where r.id = $1 and r.household_id = $2 and m.recipe_id = r.id`,
      params: [id, householdId],
    },
    { text: "delete from recipe where id = $1 and household_id = $2", params: [id, householdId] },
  ]);
}

/**
 * Turn one ingredient of a recipe off (it stays off the shopping list) or back on. Planned days that use the recipe
 * count as changed, so the list and the other phone pick it up.
 */
export async function setIngredientSkip(householdId: string, recipeId: string, ingredientId: string, skip: boolean) {
  const rows = await query(
    `update recipe_ingredient ri set skip = $4
     from recipe r
     where ri.id = $3 and ri.recipe_id = $2 and r.id = ri.recipe_id and r.household_id = $1
     returning ri.id`,
    [householdId, recipeId, ingredientId, skip],
  );
  if (rows.length === 0) return false;
  await query("update planned_meal set updated_at = now() where household_id = $1 and recipe_id = $2", [householdId, recipeId]);
  return true;
}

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
    if (existing) return existing;
  }
  const parsed = r.ingredient_lines.map(parseIngredientLine);
  const items = await resolveItems(householdId, parsed.map((p) => p.normalized_name));
  const id = randomUUID();

  await transaction([
    {
      text: `insert into recipe (id, household_id, title, source_url, image_url, servings, prep_min, cook_min, steps,
                                 import_method, needs_review)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)`,
      params: [
        id, householdId, r.title, r.source_url, r.image_url, r.servings, r.prep_min, r.cook_min,
        JSON.stringify(r.steps), r.import_method, r.needs_review,
      ],
    },
    ...(parsed.length
      ? [
          {
            text: `insert into recipe_ingredient (recipe_id, position, original_text, quantity, unit, item_id, note)
                   select $1, p.position, p.original_text, p.quantity, p.unit, p.item_id, p.note
                   from unnest($2::int[], $3::text[], $4::float8[], $5::text[], $6::uuid[], $7::text[])
                     as p(position, original_text, quantity, unit, item_id, note)`,
            params: [
              id,
              parsed.map((_, i) => i),
              parsed.map((p) => p.original_text),
              parsed.map((p) => p.quantity),
              parsed.map((p) => p.unit),
              parsed.map((p) => items.get(p.normalized_name)?.id ?? null),
              parsed.map((p) => p.note),
            ],
          },
        ]
      : []),
  ]);
  return id;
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

export async function listRecipes(householdId: string, opts: { search?: string; favoritesOnly?: boolean; limit?: number } = {}) {
  return query<Pick<Recipe, "id" | "title" | "image_url" | "favorite" | "needs_review">>(
    `select id, title, image_url, favorite, needs_review from recipe
     where household_id = $1
       and ($2::text is null or title ilike '%' || $2 || '%')
       and (not $3 or favorite)
     order by favorite desc, created_at desc
     limit $4`,
    [householdId, opts.search?.trim() || null, Boolean(opts.favoritesOnly), opts.limit ?? 500],
  );
}

export async function setFavorite(householdId: string, id: string, favorite: boolean) {
  await query("update recipe set favorite = $3 where id = $1 and household_id = $2", [id, householdId, favorite]);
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

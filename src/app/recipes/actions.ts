"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireHousehold } from "@/lib/household";
import { addMeal } from "@/lib/plan";
import { rememberPlacement } from "@/lib/items";
import {
  deleteRecipe as deleteRecipeRow, saveRecipe as saveRecipeRow, setFavorite, setIngredientSkip, setKidsChoice, setZeroEffort, updateRecipe as updateRecipeRow,
} from "@/lib/recipes";
import type { Recipe, RecipeStepRow } from "@/lib/types";
import { isValidDate, weekStart } from "@/lib/week";
import { stepsFromLines } from "@/lib/recipe-text";

const METHODS: Recipe["import_method"][] = ["jsonld", "microdata", "ai", "manual", "link_only"];

function intOrNull(value: FormDataEntryValue | null): number | null {
  const n = Number(value);
  return value !== null && value !== "" && Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), 32000) : null;
}

/** Save an imported (or hand-fixed) recipe, and plan it if it came from a day on the Week tab. */
export async function saveRecipe(formData: FormData) {
  const { household } = await requireHousehold();
  let steps: RecipeStepRow[] = [];
  try {
    const raw = JSON.parse(String(formData.get("steps") ?? "[]"));
    if (Array.isArray(raw)) steps = raw.filter((s) => s && typeof s.text === "string");
  } catch {
    steps = [];
  }
  // Pasted recipes send their steps as plain lines the user could edit.
  const stepsText = formData.get("steps_text");
  if (typeof stepsText === "string") steps = stepsFromLines(stepsText.split("\n"));
  const lines = String(formData.get("ingredients") ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const method = String(formData.get("import_method")) as Recipe["import_method"];

  const id = await saveRecipeRow(household.id, {
    title: String(formData.get("title") ?? "").trim() || "Untitled recipe",
    source_url: String(formData.get("source_url") ?? "").trim() || null,
    image_url: String(formData.get("image_url") ?? "").trim() || null,
    servings: intOrNull(formData.get("servings")),
    prep_min: intOrNull(formData.get("prep_min")),
    cook_min: intOrNull(formData.get("cook_min")),
    steps,
    import_method: METHODS.includes(method) ? method : "manual",
    needs_review: lines.length === 0,
    zero_effort: formData.get("zero_effort") === "on",
    kids_choice: formData.get("kids_choice") === "on",
    ingredient_lines: lines,
  });

  revalidatePath("/recipes");
  const planDate = String(formData.get("plan_date") ?? "");
  if (isValidDate(planDate)) {
    await addMeal(household.id, planDate, { recipe_id: id, free_text: null });
    revalidatePath("/week");
    revalidatePath("/list");
    redirect(`/week?start=${weekStart(planDate)}`);
  }
  redirect(`/recipes/${id}`);
}

export async function toggleFavorite(formData: FormData) {
  const { household } = await requireHousehold();
  const id = String(formData.get("id"));
  await setFavorite(household.id, id, formData.get("favorite") !== "true");
  revalidatePath(`/recipes/${id}`);
  revalidatePath("/recipes");
}

/** Put a recipe in the Zero Effort group (low energy dinners), or take it out. */
export async function toggleZeroEffort(formData: FormData) {
  const { household } = await requireHousehold();
  const id = String(formData.get("id"));
  await setZeroEffort(household.id, id, formData.get("zero_effort") !== "true");
  revalidatePath(`/recipes/${id}`);
  revalidatePath("/recipes");
  revalidatePath("/week");
}

/** Put a recipe in the Kid's Choice group (the kids like it and eat it), or take it out. */
export async function toggleKidsChoice(formData: FormData) {
  const { household } = await requireHousehold();
  const id = String(formData.get("id"));
  await setKidsChoice(household.id, id, formData.get("kids_choice") !== "true");
  revalidatePath(`/recipes/${id}`);
  revalidatePath("/recipes");
  revalidatePath("/week");
}

export async function deleteRecipe(formData: FormData) {
  const { household } = await requireHousehold();
  await deleteRecipeRow(household.id, String(formData.get("id")));
  revalidatePath("/recipes");
  revalidatePath("/week");
  redirect("/recipes");
}

export async function addToDay(formData: FormData) {
  const { household } = await requireHousehold();
  const date = String(formData.get("date"));
  if (!isValidDate(date)) return;
  // Joins whatever is already planned that day.
  await addMeal(household.id, date, { recipe_id: String(formData.get("id")), free_text: null });
  revalidatePath("/week");
  revalidatePath("/list");
  redirect(`/week?start=${weekStart(date)}`);
}

/** Save a recipe edited by hand (UC-03). */
export async function updateRecipe(formData: FormData) {
  const { household } = await requireHousehold();
  const id = String(formData.get("recipe_id") ?? "");
  const lines = String(formData.get("ingredients") ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const saved = await updateRecipeRow(household.id, id, {
    title: String(formData.get("title") ?? "").trim() || "Untitled recipe",
    servings: intOrNull(formData.get("servings")),
    steps: stepsFromLines(String(formData.get("steps_text") ?? "").split("\n")),
    zero_effort: formData.get("zero_effort") === "on",
    kids_choice: formData.get("kids_choice") === "on",
    ingredient_lines: lines,
  });
  if (!saved) redirect("/recipes");
  revalidatePath("/recipes");
  revalidatePath(`/recipes/${id}`);
  revalidatePath("/week");
  revalidatePath("/list");
  redirect(`/recipes/${id}`);
}

/** Change where an ingredient is bought, from a recipe. Saved in the household's item memory (UC-07). */
export async function placeIngredient(recipeId: string, itemId: string, storeId: string, sectionId: string) {
  const { household } = await requireHousehold();
  await rememberPlacement(household.id, itemId, storeId, sectionId);
  revalidatePath(`/recipes/${recipeId}/edit`);
  revalidatePath("/list");
}

/** Turn an ingredient off so it stays off the shopping list, or back on. */
export async function skipIngredient(recipeId: string, ingredientId: string, skip: boolean) {
  const { household } = await requireHousehold();
  const ok = await setIngredientSkip(household.id, recipeId, ingredientId, skip);
  if (!ok) throw new Error("Ingredient not found");
  revalidatePath(`/recipes/${recipeId}`);
  revalidatePath("/list");
  revalidatePath("/week");
}

"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireHousehold } from "@/lib/household";
import { clearMeal as clearMealRow, copyWeek, moveMeal, setMeal, setServings } from "@/lib/plan";
import { addDays, isValidDate, weekStart } from "@/lib/week";

async function save(date: string, values: { recipe_id: string | null; free_text: string | null }) {
  if (!isValidDate(date)) throw new Error("Bad date");
  const { household } = await requireHousehold();
  await setMeal(household.id, date, values);
  revalidatePath("/week");
  revalidatePath("/list");
  redirect(`/week?start=${weekStart(date)}`);
}

export async function pickRecipe(formData: FormData) {
  await save(String(formData.get("date")), { recipe_id: String(formData.get("recipe_id")), free_text: null });
}

export async function setFreeText(formData: FormData) {
  const text = String(formData.get("free_text") ?? "").trim();
  if (!text) return;
  await save(String(formData.get("date")), { recipe_id: null, free_text: text });
}

export async function clearMeal(formData: FormData) {
  const date = String(formData.get("date"));
  if (!isValidDate(date)) throw new Error("Bad date");
  const { household } = await requireHousehold();
  await clearMealRow(household.id, date);
  revalidatePath("/week");
  revalidatePath("/list");
  redirect(`/week?start=${weekStart(date)}`);
}

/** Drag a meal onto another day (or pick "Move to" on the day screen). A planned day swaps. */
export async function moveMealTo(from: string, to: string) {
  if (!isValidDate(from) || !isValidDate(to)) throw new Error("Bad date");
  const { household } = await requireHousehold();
  await moveMeal(household.id, from, to);
  revalidatePath("/week");
  revalidatePath("/list");
}

export async function moveMealForm(formData: FormData) {
  const from = String(formData.get("from"));
  await moveMealTo(from, String(formData.get("to")));
  redirect(`/week?start=${weekStart(from)}`);
}

/** Fill this week's empty days with last week's meals, day for day. */
export async function copyLastWeek(formData: FormData) {
  const raw = String(formData.get("start"));
  if (!isValidDate(raw)) throw new Error("Bad date");
  const start = weekStart(raw);
  const { household } = await requireHousehold();
  const copied = await copyWeek(household.id, addDays(start, -7), start);
  revalidatePath("/week");
  revalidatePath("/list");
  redirect(`/week?start=${start}&copied=${copied}`);
}

/** Set how many servings a day's recipe should make. "recipe" goes back to what the recipe makes. */
export async function setServingsForm(formData: FormData) {
  const date = String(formData.get("date"));
  if (!isValidDate(date)) throw new Error("Bad date");
  const raw = String(formData.get("servings") ?? "");
  const n = Math.round(Number(raw));
  const servings = raw === "recipe" || !Number.isFinite(n) || n < 1 ? null : Math.min(n, 100);
  const { household } = await requireHousehold();
  await setServings(household.id, date, servings);
  revalidatePath("/week");
  revalidatePath(`/week/${date}`);
  revalidatePath("/list");
}

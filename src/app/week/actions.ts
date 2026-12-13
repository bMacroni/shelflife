"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireHousehold } from "@/lib/household";
import { setMeal, clearMeal as clearMealRow } from "@/lib/plan";
import { isValidDate, weekStart } from "@/lib/week";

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

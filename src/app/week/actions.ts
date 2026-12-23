"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireHousehold } from "@/lib/household";
import { addMeal, copyWeek, moveMeal, removeMeal, setServings } from "@/lib/plan";
import { addDays, isValidDate, weekStart } from "@/lib/week";
import { cleanTemplateName, getTemplate, loadTemplateIntoWeek, saveWeekAsTemplate, weekTemplateName } from "@/lib/templates";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Not named "id": an input called "id" hides the form's own id, and React then drops the pressed button's
// value (the servings number, the day to move to) from what the form sends.
function mealId(formData: FormData): string {
  const id = String(formData.get("meal_id") ?? "");
  if (!UUID.test(id)) throw new Error("Bad meal");
  return id;
}

function changed(date?: string) {
  revalidatePath("/week");
  if (date) revalidatePath(`/week/${date}`);
  revalidatePath("/list");
}

/** Add to the end of the day. Whatever is already planned that day stays. */
async function add(date: string, values: { recipe_id: string | null; free_text: string | null }) {
  if (!isValidDate(date)) throw new Error("Bad date");
  const { household } = await requireHousehold();
  await addMeal(household.id, date, values);
  changed(date);
  redirect(`/week?start=${weekStart(date)}`);
}

export async function pickRecipe(formData: FormData) {
  await add(String(formData.get("date")), { recipe_id: String(formData.get("recipe_id")), free_text: null });
}

export async function setFreeText(formData: FormData) {
  const text = String(formData.get("free_text") ?? "").trim();
  if (!text) return;
  await add(String(formData.get("date")), { recipe_id: null, free_text: text });
}

/** Take one thing off a day and stay on the day, so what's left is in view. */
export async function clearMeal(formData: FormData) {
  const date = String(formData.get("date"));
  if (!isValidDate(date)) throw new Error("Bad date");
  const id = mealId(formData);
  const { household } = await requireHousehold();
  await removeMeal(household.id, id);
  changed(date);
  redirect(`/week/${date}`);
}

/** Drag one meal onto another day (or pick "Move to" on the day screen). It joins whatever is planned there. */
export async function moveMealTo(id: string, to: string) {
  if (!UUID.test(id) || !isValidDate(to)) throw new Error("Bad move");
  const { household } = await requireHousehold();
  await moveMeal(household.id, id, to);
  changed();
}

export async function moveMealForm(formData: FormData) {
  const from = String(formData.get("from"));
  await moveMealTo(mealId(formData), String(formData.get("to")));
  redirect(`/week?start=${isValidDate(from) ? weekStart(from) : ""}`);
}

/** Fill this week's empty days with last week's meals, day for day. */
export async function copyLastWeek(formData: FormData) {
  const raw = String(formData.get("start"));
  if (!isValidDate(raw)) throw new Error("Bad date");
  const start = weekStart(raw);
  const { household } = await requireHousehold();
  const copied = await copyWeek(household.id, addDays(start, -7), start);
  changed();
  redirect(`/week?start=${start}&copied=${copied}`);
}

/** Set how many servings one planned recipe should make. "recipe" goes back to what the recipe makes. */
export async function setServingsForm(formData: FormData) {
  const date = String(formData.get("date"));
  if (!isValidDate(date)) throw new Error("Bad date");
  const id = mealId(formData);
  const raw = String(formData.get("servings") ?? "");
  const n = Math.round(Number(raw));
  const servings = raw === "recipe" || !Number.isFinite(n) || n < 1 ? null : Math.min(n, 100);
  const { household } = await requireHousehold();
  await setServings(household.id, id, servings);
  changed(date);
}

/** Put a week template's meals into this week. "fill" uses only empty days; "replace" clears the week first. */
export async function loadTemplateForm(formData: FormData) {
  const raw = String(formData.get("start"));
  const templateId = String(formData.get("template_id") ?? "");
  if (!isValidDate(raw) || !UUID.test(templateId)) throw new Error("Bad template");
  const mode = formData.get("mode") === "replace" ? "replace" : "fill";
  const start = weekStart(raw);
  const { household } = await requireHousehold();
  const template = await getTemplate(household.id, templateId);
  if (!template) throw new Error("Template not found");
  const loaded = await loadTemplateIntoWeek(household.id, templateId, start, mode);
  changed();
  redirect(`/week?start=${start}&loaded=${loaded}&mode=${mode}&tpl=${encodeURIComponent(template.name)}`);
}

/** Save everything planned this week as a new template, then open it in the builder. */
export async function saveWeekTemplateForm(formData: FormData) {
  const raw = String(formData.get("start"));
  if (!isValidDate(raw)) throw new Error("Bad date");
  const start = weekStart(raw);
  const { household } = await requireHousehold();
  const id = await saveWeekAsTemplate(household.id, start, cleanTemplateName(formData.get("name"), weekTemplateName(start)));
  revalidatePath("/more/templates");
  redirect(`/more/templates/${id}`);
}

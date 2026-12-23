"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireHousehold } from "@/lib/household";
import {
  addTemplateMeal,
  cleanTemplateName,
  createTemplate,
  deleteTemplate,
  isTemplateDay,
  moveTemplateMeal,
  removeTemplateMeal,
  renameTemplate,
} from "@/lib/templates";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuid(formData: FormData, key: string): string {
  const id = String(formData.get(key) ?? "");
  if (!UUID.test(id)) throw new Error("Bad id");
  return id;
}

function day(formData: FormData, key = "day"): number {
  const d = isTemplateDay(formData.get(key));
  if (d === null) throw new Error("Bad day");
  return d;
}

function changed(templateId?: string) {
  revalidatePath("/more/templates");
  if (templateId) revalidatePath(`/more/templates/${templateId}`);
  revalidatePath("/week/templates");
}

export async function newTemplate(formData: FormData) {
  const { household } = await requireHousehold();
  const id = await createTemplate(household.id, cleanTemplateName(formData.get("name"), "New template"));
  changed();
  redirect(`/more/templates/${id}`);
}

export async function renameTemplateForm(formData: FormData) {
  const id = uuid(formData, "template_id");
  const { household } = await requireHousehold();
  await renameTemplate(household.id, id, cleanTemplateName(formData.get("name"), "Week template"));
  changed(id);
}

export async function deleteTemplateForm(formData: FormData) {
  const id = uuid(formData, "template_id");
  const { household } = await requireHousehold();
  await deleteTemplate(household.id, id);
  changed();
  redirect("/more/templates");
}

async function add(formData: FormData, values: { recipe_id: string | null; free_text: string | null }) {
  const id = uuid(formData, "template_id");
  const d = day(formData);
  const { household } = await requireHousehold();
  await addTemplateMeal(household.id, id, d, values);
  changed(id);
  redirect(`/more/templates/${id}#day-${d}`);
}

export async function addTemplateRecipe(formData: FormData) {
  await add(formData, { recipe_id: uuid(formData, "recipe_id"), free_text: null });
}

export async function addTemplateText(formData: FormData) {
  const text = String(formData.get("free_text") ?? "").trim();
  if (!text) return;
  await add(formData, { recipe_id: null, free_text: text.slice(0, 200) });
}

export async function removeTemplateMealForm(formData: FormData) {
  const id = uuid(formData, "template_id");
  const { household } = await requireHousehold();
  await removeTemplateMeal(household.id, id, uuid(formData, "meal_id"));
  changed(id);
}

export async function moveTemplateMealForm(formData: FormData) {
  const id = uuid(formData, "template_id");
  const to = day(formData, "to");
  const { household } = await requireHousehold();
  await moveTemplateMeal(household.id, id, uuid(formData, "meal_id"), to);
  changed(id);
  redirect(`/more/templates/${id}#day-${to}`);
}

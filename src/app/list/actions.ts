"use server";

import { revalidatePath } from "next/cache";
import { requireHousehold } from "@/lib/household";
import { parseIngredientLine } from "@/lib/ingredient-parser";
import { rememberPlacement, resolveItems } from "@/lib/items";
import {
  addOneOffLine,
  getList,
  loadListLines,
  moveLine,
  placeLine,
  removeLine,
  setLineChecked,
  setLineHaveIt,
} from "@/lib/list";
import { formatAmount } from "@/lib/units";
import { isValidDate } from "@/lib/week";

/** A one-off item for this week only, like "birthday candles". */
export async function addOneOff(formData: FormData) {
  const week = String(formData.get("week"));
  const text = String(formData.get("text") ?? "").trim();
  if (!text || !isValidDate(week)) return;
  const { household } = await requireHousehold();
  const parsed = parseIngredientLine(text);
  const item = (await resolveItems(household.id, [parsed.normalized_name])).get(parsed.normalized_name);
  if (!item) return;
  await addOneOffLine(household.id, week, item, formatAmount({ quantity: parsed.quantity, unit: parsed.unit }));
  revalidatePath("/list");
}

export async function setHaveIt(lineId: string, haveIt: boolean) {
  const { household } = await requireHousehold();
  await setLineHaveIt(household.id, lineId, haveIt);
  revalidatePath("/list");
}

export async function setChecked(lineId: string, checked: boolean) {
  const { household, user } = await requireHousehold();
  await setLineChecked(household.id, lineId, checked, user.id);
}

export async function moveToStore(lineId: string, storeId: string) {
  const { household } = await requireHousehold();
  await moveLine(household.id, lineId, storeId);
}

/**
 * Fix an item's store or section (UC-07). Saves it on this list and in the household's item memory,
 * so the item lands in the right place on every later list.
 */
export async function correctPlacement(lineId: string, storeId: string, sectionId: string) {
  const { household } = await requireHousehold();
  const itemId = await placeLine(household.id, lineId, storeId, sectionId);
  if (itemId) await rememberPlacement(household.id, itemId, storeId, sectionId);
  revalidatePath("/list");
}

/** Take a line off the list for good (and out of this week's recipes or the staples, so it stays gone). */
export async function removeFromList(lineId: string) {
  const { household } = await requireHousehold();
  await removeLine(household.id, lineId);
  revalidatePath("/list");
  revalidatePath("/more/staples");
  revalidatePath("/recipes", "layout");
}

/** Fresh lines for Shop mode. */
export async function fetchLines(listId: string) {
  const { household } = await requireHousehold();
  const list = await getList(household.id, listId);
  return list ? loadListLines(list.id) : [];
}

"use server";

import { revalidatePath } from "next/cache";
import { requireHousehold } from "@/lib/household";
import { parseIngredientLine } from "@/lib/ingredient-parser";
import { resolveItems } from "@/lib/items";
import { addSupplyToList, setSupply, snoozeSupply } from "@/lib/supplies";
import { addDays, listWeekFor, todayIn } from "@/lib/week";

function refresh() {
  revalidatePath("/more/supplies");
  revalidatePath("/list");
}

/** Start tracking a household supply, like "diapers" or "dish soap". */
export async function addSupply(formData: FormData) {
  const text = String(formData.get("text") ?? "").trim();
  if (!text) return;
  const { household } = await requireHousehold();
  const parsed = parseIngredientLine(text);
  const item = (await resolveItems(household.id, [parsed.normalized_name])).get(parsed.normalized_name);
  if (!item) return;
  await setSupply(household.id, item.id, true);
  refresh();
}

/** Stop tracking it. The item and its history stay, so turning it back on picks up where it left off. */
export async function removeSupply(formData: FormData) {
  const { household } = await requireHousehold();
  await setSupply(household.id, String(formData.get("item_id")), false);
  refresh();
}

/** "Running low", or "Add" on a "probably due" suggestion: on this week's list it goes. */
export async function runningLow(formData: FormData) {
  const { household } = await requireHousehold();
  const week = listWeekFor(todayIn(household.time_zone));
  await addSupplyToList(household.id, week, String(formData.get("item_id")));
  refresh();
}

/** "Not yet": hide the suggestion until next week's list. */
export async function notYet(formData: FormData) {
  const { household } = await requireHousehold();
  const week = listWeekFor(todayIn(household.time_zone));
  await snoozeSupply(household.id, String(formData.get("item_id")), addDays(week, 7));
  refresh();
}

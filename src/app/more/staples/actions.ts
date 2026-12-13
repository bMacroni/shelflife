"use server";

import { revalidatePath } from "next/cache";
import { requireHousehold } from "@/lib/household";
import { parseIngredientLine } from "@/lib/ingredient-parser";
import { rememberPlacement, resolveItems } from "@/lib/items";
import { skipStapleForWeek } from "@/lib/list";
import { pauseStapleUntil, removeStaple as removeStapleRow, setStapleActive, setStapleFrequency, upsertStaple } from "@/lib/staples";
import { frequencySettings, parseFrequency, pauseDate } from "@/lib/staple-schedule";
import { isValidDate, listWeekFor, todayIn } from "@/lib/week";

function refresh() {
  revalidatePath("/more/staples");
  revalidatePath("/list");
}

/** Add a staple like "1 gallon milk" or "eggs". Picking a store and section also teaches the item memory. */
export async function addStaple(formData: FormData) {
  const text = String(formData.get("text") ?? "").trim();
  if (!text) return;
  const { household } = await requireHousehold();
  const parsed = parseIngredientLine(text);
  const item = (await resolveItems(household.id, [parsed.normalized_name])).get(parsed.normalized_name);
  if (!item) return;
  const storeId = String(formData.get("store_id") ?? "");
  const sectionId = String(formData.get("section_id") ?? "");
  if (storeId && sectionId) await rememberPlacement(household.id, item.id, storeId, sectionId);
  const listWeek = listWeekFor(todayIn(household.time_zone));
  const often = frequencySettings(parseFrequency(formData.get("often")), listWeek, listWeek);
  await upsertStaple(household.id, item.id, parsed.quantity, parsed.unit, often.start_week, often.every_n_weeks);
  refresh();
}

/** Every week, or every other week starting on this week's list or next week's. */
export async function changeFrequency(formData: FormData) {
  const { household } = await requireHousehold();
  const currentStart = String(formData.get("start_week") ?? "");
  const listWeek = listWeekFor(todayIn(household.time_zone));
  const often = frequencySettings(
    parseFrequency(formData.get("often")),
    listWeek,
    isValidDate(currentStart) ? currentStart : listWeek,
  );
  await setStapleFrequency(household.id, String(formData.get("id")), often.every_n_weeks, often.start_week);
  refresh();
}

/** Pause (until turned back on) or resume a staple. Resuming also clears a pause date. */
export async function toggleStaple(formData: FormData) {
  const { household } = await requireHousehold();
  await setStapleActive(household.id, String(formData.get("id")), formData.get("active") !== "true");
  refresh();
}

/** Pause until a date. A date in the past is ignored. */
export async function pauseUntil(formData: FormData) {
  const { household } = await requireHousehold();
  const until = pauseDate(formData.get("until"), todayIn(household.time_zone));
  if (!until) return;
  await pauseStapleUntil(household.id, String(formData.get("id")), until);
  refresh();
}

export async function removeStaple(formData: FormData) {
  const { household } = await requireHousehold();
  await removeStapleRow(household.id, String(formData.get("id")));
  refresh();
}

/** Skip a staple on this week's list only. It comes back next week. */
export async function skipThisWeek(formData: FormData) {
  const { household } = await requireHousehold();
  const week = listWeekFor(todayIn(household.time_zone));
  await skipStapleForWeek(household.id, week, String(formData.get("item_id")), formData.get("skipped") !== "true");
  refresh();
}

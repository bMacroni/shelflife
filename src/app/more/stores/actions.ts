"use server";

import { revalidatePath } from "next/cache";
import { addStore, requireHousehold, saveSectionOrder } from "@/lib/household";
import { cleanStoreName } from "@/lib/stores";

export async function saveOrder(storeId: string, sectionIds: string[]) {
  if (!Array.isArray(sectionIds) || sectionIds.some((id) => typeof id !== "string")) throw new Error("Bad order");
  const { household } = await requireHousehold();
  await saveSectionOrder(household.id, storeId, sectionIds);
  revalidatePath("/list");
  revalidatePath("/more/stores");
}

export async function createStore(rawName: string): Promise<{ id: string } | { error: string }> {
  const name = cleanStoreName(rawName);
  if (!name) return { error: "Give the store a name of up to 40 letters." };
  const { household } = await requireHousehold();
  const id = await addStore(household.id, name);
  if (!id) return { error: `You already have a store called ${name}.` };
  revalidatePath("/list");
  revalidatePath("/more/stores");
  return { id };
}

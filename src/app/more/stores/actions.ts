"use server";

import { revalidatePath } from "next/cache";
import { requireHousehold, saveSectionOrder } from "@/lib/household";

export async function saveOrder(storeId: string, sectionIds: string[]) {
  if (!Array.isArray(sectionIds) || sectionIds.some((id) => typeof id !== "string")) throw new Error("Bad order");
  const { household } = await requireHousehold();
  await saveSectionOrder(household.id, storeId, sectionIds);
  revalidatePath("/list");
  revalidatePath("/more/stores");
}

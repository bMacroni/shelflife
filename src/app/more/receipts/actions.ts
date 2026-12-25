"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { readReceiptWithAI, aiEnabled, type ReceiptImage } from "@/lib/ai";
import { loadLayout, requireHousehold } from "@/lib/household";
import { parseMoney } from "@/lib/prices";
import { cleanReadReceipt, matchStore } from "@/lib/receipt-read";
import { createReceipt, deleteReceipt, itemNamesForMatching, saveReceipt, type EditedLine } from "@/lib/receipts";
import { isValidDate, listWeekFor, todayIn } from "@/lib/week";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_PHOTOS = 3;
const MAX_BYTES = 1_500_000; // each photo is shrunk on the phone first, so this is generous

function refresh() {
  revalidatePath("/more/receipts");
  revalidatePath("/list");
}

export type ReadResult = { error: string } | null;

/** Read the receipt photos, save what was read, and open it to look over. */
export async function readReceipt(_prev: ReadResult, formData: FormData): Promise<ReadResult> {
  const { household, user } = await requireHousehold();
  if (!aiEnabled()) {
    return { error: "Reading receipts needs the AI key (ANTHROPIC_API_KEY) set in Vercel. Nothing was saved." };
  }
  const files = formData.getAll("photo").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return { error: "Take or pick a photo of the receipt first." };
  if (files.length > MAX_PHOTOS) return { error: `Use up to ${MAX_PHOTOS} photos for one receipt.` };
  const images: ReceiptImage[] = [];
  for (const file of files) {
    if (!IMAGE_TYPES.has(file.type)) return { error: "That file isn't a photo Shelf Life can read. Try a JPEG or PNG." };
    if (file.size > MAX_BYTES) return { error: "That photo is too big. Try again, or take it a little farther away." };
    images.push({ media_type: file.type as ReceiptImage["media_type"], data: Buffer.from(await file.arrayBuffer()).toString("base64") });
  }

  const today = todayIn(household.time_zone);
  const [names, layout] = await Promise.all([itemNamesForMatching(household.id, listWeekFor(today)), loadLayout(household.id)]);
  const read = cleanReadReceipt(await readReceiptWithAI(images, names), names);
  if (!read) {
    return { error: "Shelf Life couldn't read that receipt. Try a sharper photo in good light, flat and filling the screen." };
  }

  const picked = String(formData.get("store_id") ?? "");
  const storeId = layout.stores.some((s) => s.id === picked && !s.is_either) ? picked : matchStore(read.store, layout.stores);
  // A receipt dated in the future or years back is a misread; today is the better guess.
  const date = read.date && read.date <= today && read.date > `${Number(today.slice(0, 4)) - 2}` ? read.date : today;
  const id = await createReceipt(household.id, user.id, storeId, date, read);
  refresh();
  redirect(`/more/receipts/${id}?new=1`);
}

/** Save someone's corrections. Blank item names mean "not tracked"; blank prices drop the line. */
export async function saveReceiptEdits(formData: FormData) {
  const { household } = await requireHousehold();
  const id = String(formData.get("id") ?? "");
  const texts = formData.getAll("text").map(String);
  const names = formData.getAll("name").map(String);
  const prices = formData.getAll("price").map(String);
  const counts = formData.getAll("count").map(String);
  const lines: EditedLine[] = [];
  texts.forEach((text, i) => {
    const price = parseMoney(prices[i] ?? "");
    const name = (names[i] ?? "").trim().slice(0, 80);
    if (price == null || price === 0) return;
    const count = Number.parseInt(counts[i] ?? "1", 10);
    lines.push({
      text: text.trim().slice(0, 120) || name || "Item",
      name,
      price_cents: price,
      count: Number.isFinite(count) && count > 0 && count < 100 ? count : 1,
    });
  });
  const date = String(formData.get("date") ?? "");
  const total = parseMoney(String(formData.get("total") ?? ""));
  await saveReceipt(household.id, id, {
    storeId: String(formData.get("store_id") ?? "") || null,
    date: isValidDate(date) ? date : todayIn(household.time_zone),
    totalCents: total,
    lines,
  });
  refresh();
  redirect("/more/receipts");
}

export async function removeReceipt(formData: FormData) {
  const { household } = await requireHousehold();
  await deleteReceipt(household.id, String(formData.get("id") ?? ""));
  refresh();
  redirect("/more/receipts");
}

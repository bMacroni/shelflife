import { notFound } from "next/navigation";
import { loadLayout, requireHousehold } from "@/lib/household";
import { ensureList, loadListLines } from "@/lib/list";
import { isValidDate, listWeekFor, todayIn, weekStart } from "@/lib/week";
import { ShopMode } from "./ShopMode";

export default async function ShopPage({
  params,
  searchParams,
}: {
  params: Promise<{ storeId: string }>;
  searchParams: Promise<{ week?: string }>;
}) {
  const { storeId } = await params;
  const { week: rawWeek } = await searchParams;
  const { household } = await requireHousehold();
  const week = isValidDate(rawWeek) ? weekStart(rawWeek) : listWeekFor(todayIn(household.time_zone));
  const layout = await loadLayout(household.id);
  if (!layout.stores.some((s) => s.id === storeId && !s.is_either)) notFound();
  const list = await ensureList(household.id, week);
  const lines = await loadListLines(list.id);
  return <ShopMode storeId={storeId} listId={list.id} week={week} layout={layout} initialLines={lines} />;
}

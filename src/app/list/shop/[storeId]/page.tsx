import { notFound } from "next/navigation";
import { loadLayout, requireHousehold } from "@/lib/household";
import { carryForwardOneOffs, ensureList, listVersion, loadListLines } from "@/lib/list";
import { loadPriceBook } from "@/lib/receipts";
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
  const currentWeek = listWeekFor(todayIn(household.time_zone));
  const week = isValidDate(rawWeek) ? weekStart(rawWeek) : currentWeek;
  const layout = await loadLayout(household.id);
  if (!layout.stores.some((s) => s.id === storeId && !s.is_either)) notFound();
  const list = await ensureList(household.id, week);
  if (week === currentWeek) await carryForwardOneOffs(household.id, list); // in case Shop is opened before List
  const version = await listVersion(list.id); // read first, so a change in between shows up right away
  const [lines, prices] = await Promise.all([loadListLines(list.id), loadPriceBook(household.id)]);
  return (
    <ShopMode storeId={storeId} listId={list.id} version={version} week={week} layout={layout} initialLines={lines} prices={prices} />
  );
}

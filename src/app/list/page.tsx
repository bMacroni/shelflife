import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Page } from "@/components/TabBar";
import { LiveRefresh } from "@/components/LiveRefresh";
import { loadLayout, requireHousehold } from "@/lib/household";
import { carriedItemIds, ensureList, loadListLines, loadWeekMeals, rebuildList } from "@/lib/list";
import { addDays, formatWeekRange, isValidDate, listWeekFor, todayIn, weekStart } from "@/lib/week";
import { addOneOff } from "./actions";
import { ListView } from "./ListView";

export default async function ListPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week: rawWeek } = await searchParams;
  const { household } = await requireHousehold();
  const currentWeek = listWeekFor(todayIn(household.time_zone));
  const week = isValidDate(rawWeek) ? weekStart(rawWeek) : currentWeek;

  const list = await ensureList(household.id, week);
  // The list always matches the current plan and staples; this week's list also picks up last week's open one-offs.
  await rebuildList(household.id, list, { carryForward: week === currentWeek });
  const [allLines, layout, meals, carried] = await Promise.all([
    loadListLines(list.id),
    loadLayout(household.id),
    loadWeekMeals(household.id, week),
    carriedItemIds(household.id, list),
  ]);
  const lines = allLines.map((l) => ({ ...l, from_last_week: l.origin === "one_off" && carried.has(l.item_id) }));
  const mealTitles = Object.fromEntries(meals.map((m) => [m.id, m.recipe?.title ?? m.free_text ?? ""]));
  const shopStores = layout.stores.filter((s) => !s.is_either);

  return (
    <Page title="List" tone="pink">
      <LiveRefresh scope="list" id={list.id} />
      <div className="mb-3 flex items-center justify-between">
        <Link href={`/list?week=${addDays(week, -7)}`} className="btn-secondary px-3" aria-label="Previous week">
          <Icon name="chevronLeft" />
        </Link>
        <p className="font-medium">{formatWeekRange(week)}</p>
        <Link href={`/list?week=${addDays(week, 7)}`} className="btn-secondary px-3" aria-label="Next week">
          <Icon name="chevronRight" />
        </Link>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-2">
        {shopStores.map((s) => (
          <Link key={s.id} href={`/list/shop/${s.id}?week=${week}`} className="btn-primary">
            Shop {s.name}
          </Link>
        ))}
      </div>
      <form action={addOneOff} className="mb-5 flex gap-2">
        <input type="hidden" name="week" value={week} />
        <input name="text" placeholder="Add an item for this week" className="input" required />
        <button className="btn-secondary">Add</button>
      </form>
      <ListView lines={lines} layout={layout} mealTitles={mealTitles} />
    </Page>
  );
}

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

  return (
    <Page title="List" tone="pink">
      <LiveRefresh scope="list" id={list.id} />
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="font-display text-lg font-extrabold uppercase">{formatWeekRange(week)}</p>
        <div className="flex gap-2">
          <Link
            href={`/list?week=${addDays(week, -7)}`}
            className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-stone-300"
            aria-label="Previous week"
          >
            <Icon name="chevronLeft" />
          </Link>
          <Link
            href={`/list?week=${addDays(week, 7)}`}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-ink text-night"
            aria-label="Next week"
          >
            <Icon name="chevronRight" />
          </Link>
        </div>
      </div>
      <form action={addOneOff} className="mb-6 flex gap-2">
        <input type="hidden" name="week" value={week} />
        <input name="text" placeholder="Add an item for this week" aria-label="Add an item for this week" className="input" required />
        <button className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-pink text-night" aria-label="Add">
          <Icon name="plus" size={24} />
        </button>
      </form>
      <ListView lines={lines} layout={layout} mealTitles={mealTitles} week={week} />
    </Page>
  );
}

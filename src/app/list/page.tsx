import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Page } from "@/components/TabBar";
import { requireHousehold } from "@/lib/household";
import { ensureList, loadListScreen, rebuildList } from "@/lib/list";
import { listSupplies } from "@/lib/supplies";
import { describeDue } from "@/lib/supply-pace";
import { addDays, formatWeekRange, isValidDate, listWeekFor, todayIn, weekStart } from "@/lib/week";
import { notYet, runningLow } from "../more/supplies/actions";
import { addOneOff } from "./actions";
import { ListView } from "./ListView";

export default async function ListPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week: rawWeek } = await searchParams;
  const { household } = await requireHousehold();
  const currentWeek = listWeekFor(todayIn(household.time_zone));
  const week = isValidDate(rawWeek) ? weekStart(rawWeek) : currentWeek;

  const list = await ensureList(household.id, week);
  // The list always matches the current plan and staples; this week's list also picks up last week's open one-offs.
  const meals = await rebuildList(household.id, list, { carryForward: week === currentWeek });
  const { version, lines: allLines, layout, carried, prices } = await loadListScreen(household.id, list);
  const lines = allLines.map((l) => ({ ...l, from_last_week: l.origin === "one_off" && carried.has(l.item_id) }));
  const mealTitles = Object.fromEntries(meals.map((m) => [m.id, m.recipe?.title ?? m.free_text ?? ""]));
  // Household supplies that are probably running out, suggested on this week's list only.
  // After the list is rebuilt, so a supply that a recipe or staple just added isn't suggested too.
  const due = week === currentWeek ? (await listSupplies(household.id, week)).filter((s) => s.suggest) : [];

  return (
    <Page title="List" tone="pink">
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
      {due.length > 0 && (
        <section className="card mb-6 p-4" aria-label="Probably due">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h2 className="font-display text-lg font-extrabold uppercase text-amber-500">Probably due</h2>
            <Link href="/more/supplies" className="text-sm text-stone-500 underline">
              Household supplies
            </Link>
          </div>
          <ul className="divide-y divide-stone-100">
            {due.map((s) => (
              <li key={s.item.id} className="flex flex-wrap items-center gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{s.item.name}</p>
                  <p className="text-sm text-stone-500">{describeDue(s.pace)}</p>
                </div>
                <form action={notYet}>
                  <input type="hidden" name="item_id" value={s.item.id} />
                  <button className="btn-secondary text-sm">Not yet</button>
                </form>
                <form action={runningLow}>
                  <input type="hidden" name="item_id" value={s.item.id} />
                  <button className="btn-primary text-sm">Add</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ListView
        listId={list.id}
        version={version}
        lines={lines}
        carriedIds={[...carried]}
        layout={layout}
        mealTitles={mealTitles}
        week={week}
        prices={prices}
      />
    </Page>
  );
}

import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Page } from "@/components/TabBar";
import { LiveRefresh } from "@/components/LiveRefresh";
import { copyLastWeek } from "./actions";
import { WeekDays, type DayRow } from "./WeekDays";
import { requireHousehold } from "@/lib/household";
import { loadWeekMeals, planVersion } from "@/lib/list";
import { addDays, DAY_NAMES, formatShortDate, formatWeekRange, isValidDate, todayIn, weekDates, weekStart } from "@/lib/week";

export default async function WeekPage({ searchParams }: { searchParams: Promise<{ start?: string; copied?: string; loaded?: string; mode?: string; tpl?: string }> }) {
  const { start: rawStart, copied, loaded, mode, tpl } = await searchParams;
  const { household } = await requireHousehold();
  const today = todayIn(household.time_zone);
  const start = isValidDate(rawStart) ? weekStart(rawStart) : weekStart(today);
  const [meals, lastWeek, version] = await Promise.all([
    loadWeekMeals(household.id, start),
    loadWeekMeals(household.id, addDays(start, -7)),
    planVersion(household.id),
  ]);
  // A day can hold several meals; they come back in the order they're listed on the day.
  const byDate = new Map<string, typeof meals>();
  for (const m of meals) byDate.set(m.date, [...(byDate.get(m.date) ?? []), m]);
  const days: DayRow[] = weekDates(start).map((date, i) => ({
    date,
    day: DAY_NAMES[i].slice(0, 3),
    shortDate: formatShortDate(date),
    isToday: date === today,
    meals: (byDate.get(date) ?? []).map((meal) => ({
      id: meal.id,
      title: meal.recipe?.title ?? meal.free_text ?? "",
      image: meal.recipe?.image_url ?? null,
      // Only worth showing when the day makes a different amount than the recipe.
      servings: meal.recipe && meal.servings && meal.servings !== meal.recipe.servings ? meal.servings : null,
    })),
  }));
  // Last week's meals that would land on a day that's still empty.
  const copyable = lastWeek.filter((m) => !byDate.has(addDays(m.date, 7))).length;

  return (
    <Page title="Week">
      <LiveRefresh scope="plan" initial={version} />
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="font-display text-lg font-extrabold uppercase">{formatWeekRange(start)}</p>
        <div className="flex gap-2">
          <Link
            href={`/week?start=${addDays(start, -7)}`}
            className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-stone-300"
            aria-label="Previous week"
          >
            <Icon name="chevronLeft" />
          </Link>
          <Link
            href={`/week?start=${addDays(start, 7)}`}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-ink text-night"
            aria-label="Next week"
          >
            <Icon name="chevronRight" />
          </Link>
        </div>
      </div>
      {copied !== undefined && (
        <p className="mb-3 rounded-2xl bg-brand-light p-3 text-sm text-brand">
          {copied === "0"
            ? "Nothing new to copy. Days you'd already planned stay as they are."
            : `Copied ${copied} meal${copied === "1" ? "" : "s"} from last week into the empty days.`}
        </p>
      )}
      {loaded !== undefined && (
        <p className="mb-3 rounded-2xl bg-brand-light p-3 text-sm text-brand">
          {loaded === "0"
            ? `Nothing to add from ${tpl ?? "that template"}. Days you'd already planned stay as they are.`
            : mode === "replace"
              ? `Replaced this week with ${tpl ?? "the template"} (${loaded} meal${loaded === "1" ? "" : "s"}).`
              : `Loaded ${loaded} meal${loaded === "1" ? "" : "s"} from ${tpl ?? "the template"} into the empty days.`}
        </p>
      )}
      <WeekDays days={days} />
      {copyable > 0 && (
        <form action={copyLastWeek} className="mt-4">
          <input type="hidden" name="start" value={start} />
          <button className="btn-secondary w-full">
            <Icon name="copy" size={18} />
            Copy last week ({copyable} meal{copyable === 1 ? "" : "s"} into empty days)
          </button>
        </form>
      )}
      <Link href={`/week/templates?start=${start}`} className="btn-secondary mt-3 w-full">
        <Icon name="book" size={18} />
        Templates: load one or save this week
      </Link>
    </Page>
  );
}

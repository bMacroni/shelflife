import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Page } from "@/components/TabBar";
import { LiveRefresh } from "@/components/LiveRefresh";
import { copyLastWeek } from "./actions";
import { WeekDays, type DayRow } from "./WeekDays";
import { requireHousehold } from "@/lib/household";
import { loadWeekMeals } from "@/lib/list";
import { addDays, DAY_NAMES, formatShortDate, formatWeekRange, isValidDate, todayIn, weekDates, weekStart } from "@/lib/week";

export default async function WeekPage({ searchParams }: { searchParams: Promise<{ start?: string; copied?: string }> }) {
  const { start: rawStart, copied } = await searchParams;
  const { household } = await requireHousehold();
  const today = todayIn(household.time_zone);
  const start = isValidDate(rawStart) ? weekStart(rawStart) : weekStart(today);
  const [meals, lastWeek] = await Promise.all([
    loadWeekMeals(household.id, start),
    loadWeekMeals(household.id, addDays(start, -7)),
  ]);
  const byDate = new Map(meals.map((m) => [m.date, m]));
  const days: DayRow[] = weekDates(start).map((date, i) => {
    const meal = byDate.get(date);
    return {
      date,
      day: DAY_NAMES[i].slice(0, 3),
      shortDate: formatShortDate(date),
      isToday: date === today,
      meal: meal
        ? {
            title: meal.recipe?.title ?? meal.free_text ?? "",
            image: meal.recipe?.image_url ?? null,
            // Only worth showing when the day makes a different amount than the recipe.
            servings: meal.recipe && meal.servings && meal.servings !== meal.recipe.servings ? meal.servings : null,
          }
        : null,
    };
  });
  // Last week's meals that would land on a day that's still empty.
  const copyable = lastWeek.filter((m) => !byDate.has(addDays(m.date, 7))).length;

  return (
    <Page title="Week">
      <LiveRefresh scope="plan" />
      <div className="mb-3 flex items-center justify-between">
        <Link href={`/week?start=${addDays(start, -7)}`} className="btn-secondary px-3" aria-label="Previous week">
          <Icon name="chevronLeft" />
        </Link>
        <p className="font-medium">{formatWeekRange(start)}</p>
        <Link href={`/week?start=${addDays(start, 7)}`} className="btn-secondary px-3" aria-label="Next week">
          <Icon name="chevronRight" />
        </Link>
      </div>
      {copied !== undefined && (
        <p className="mb-3 rounded-xl bg-brand-light p-3 text-sm">
          {copied === "0"
            ? "Nothing new to copy. Days you'd already planned stay as they are."
            : `Copied ${copied} meal${copied === "1" ? "" : "s"} from last week into the empty days.`}
        </p>
      )}
      <WeekDays days={days} />
      {copyable > 0 && (
        <form action={copyLastWeek} className="mt-4">
          <input type="hidden" name="start" value={start} />
          <button className="btn-secondary w-full">
            Copy last week ({copyable} meal{copyable === 1 ? "" : "s"} into empty days)
          </button>
        </form>
      )}
    </Page>
  );
}

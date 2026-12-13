import Link from "next/link";
import { Page } from "@/components/TabBar";
import { LiveRefresh } from "@/components/LiveRefresh";
import { requireHousehold } from "@/lib/household";
import { loadWeekMeals } from "@/lib/list";
import { addDays, DAY_NAMES, formatShortDate, formatWeekRange, isValidDate, todayIn, weekDates, weekStart } from "@/lib/week";

export default async function WeekPage({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  const { start: rawStart } = await searchParams;
  const { household } = await requireHousehold();
  const today = todayIn(household.time_zone);
  const start = isValidDate(rawStart) ? weekStart(rawStart) : weekStart(today);
  const meals = await loadWeekMeals(household.id, start);
  const byDate = new Map(meals.map((m) => [m.date, m]));

  return (
    <Page title="Week">
      <LiveRefresh scope="plan" />
      <div className="mb-3 flex items-center justify-between">
        <Link href={`/week?start=${addDays(start, -7)}`} className="btn-secondary px-3" aria-label="Previous week">
          ←
        </Link>
        <p className="font-medium">{formatWeekRange(start)}</p>
        <Link href={`/week?start=${addDays(start, 7)}`} className="btn-secondary px-3" aria-label="Next week">
          →
        </Link>
      </div>
      <ul className="space-y-2">
        {weekDates(start).map((date, i) => {
          const meal = byDate.get(date);
          const isToday = date === today;
          return (
            <li key={date}>
              <Link
                href={`/week/${date}`}
                className={`card flex min-h-16 items-center gap-3 p-3 ${isToday ? "border-brand ring-2 ring-brand/30" : ""}`}
              >
                <div className="w-14 shrink-0 text-center">
                  <p className={`text-sm font-semibold ${isToday ? "text-brand" : ""}`}>{DAY_NAMES[i].slice(0, 3)}</p>
                  <p className="text-xs text-stone-500">{formatShortDate(date)}</p>
                </div>
                {meal?.recipe?.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={meal.recipe.image_url} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                )}
                <p className={`flex-1 ${meal ? "font-medium" : "text-stone-400"}`}>
                  {meal?.recipe?.title ?? meal?.free_text ?? "Tap to plan dinner"}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </Page>
  );
}

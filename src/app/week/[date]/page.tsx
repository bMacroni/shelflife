import Link from "next/link";
import { Icon } from "@/components/Icon";
import { notFound } from "next/navigation";
import { Page } from "@/components/TabBar";
import { query } from "@/lib/db";
import { requireHousehold } from "@/lib/household";
import { loadDayMeals, type DayMeal } from "@/lib/plan";
import { DAY_NAMES, dayOfWeek, formatShortDate, isValidDate, weekDates, weekStart } from "@/lib/week";
import { clearMeal, moveMealForm, pickRecipe, setFreeText, setServingsForm } from "../actions";

export default async function DayPage({
  params,
  searchParams,
}: {
  params: Promise<{ date: string }>;
  searchParams: Promise<{ q?: string; group?: string }>;
}) {
  const { date } = await params;
  const { q, group } = await searchParams;
  // The day picker can show only one group: Zero Effort dinners or the kids' picks.
  const filter = group === "zero" || group === "kids" ? group : null;
  const zeroOnly = filter === "zero";
  const kidsOnly = filter === "kids";
  if (!isValidDate(date)) notFound();
  const { household } = await requireHousehold();
  const [meals, recipes] = await Promise.all([
    loadDayMeals(household.id, date),
    query<{ id: string; title: string; favorite: boolean; zero_effort: boolean; kids_choice: boolean }>(
      `select id, title, favorite, zero_effort, kids_choice from recipe
       where household_id = $1 and ($2::text is null or title ilike '%' || $2 || '%')
         and (not $3 or zero_effort) and (not $4 or kids_choice)
       order by favorite desc, created_at desc limit $5`,
      [household.id, q?.trim() || null, zeroOnly, kidsOnly, filter ? 200 : 30],
    ),
  ]);
  const planned = meals.length > 0;

  return (
    <Page
      title={`${DAY_NAMES[dayOfWeek(date)]}, ${formatShortDate(date)}`}
      action={
        <Link href={`/week?start=${weekStart(date)}`} className="text-brand">
          Done
        </Link>
      }
    >
      {planned && (
        <section className="mb-6 space-y-3">
          {meals.map((meal) => (
            <PlannedMealCard key={meal.id} meal={meal} date={date} />
          ))}
        </section>
      )}

      {planned && (
        <div className="mb-4">
          <h2 className="font-display text-lg font-extrabold uppercase">Add another</h2>
          <p className="text-sm text-stone-500">A side, a second recipe or anything else. What&apos;s above stays.</p>
        </div>
      )}

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">Paste a recipe link</h2>
        <form action="/recipes/import" className="flex gap-2">
          <input type="hidden" name="date" value={date} />
          <input name="url" type="url" required placeholder="https://…" className="input" />
          <button className="btn-primary">Import</button>
        </form>
        <p className="mt-2 text-sm">
          <Link href={`/recipes/new?date=${date}`} className="text-brand underline">
            No link? Add a recipe by hand
          </Link>
        </p>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">Pick a saved recipe</h2>
        <div className="mb-2 flex gap-2 overflow-x-auto" role="group" aria-label="Which recipes">
          <Link
            href={`/week/${date}${q ? `?q=${encodeURIComponent(q)}` : ""}`}
            aria-current={!filter ? "true" : undefined}
            className={`btn whitespace-nowrap px-4 text-sm ${!filter ? "bg-brand text-night" : "border-2 border-stone-300 bg-surface text-ink"}`}
          >
            All
          </Link>
          <Link
            href={`/week/${date}?group=zero${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            aria-current={zeroOnly ? "true" : undefined}
            className={`btn whitespace-nowrap px-4 text-sm ${zeroOnly ? "bg-amber text-night" : "border-2 border-stone-300 bg-surface text-ink"}`}
          >
            <Icon name="bolt" size={16} filled={zeroOnly} />
            Zero Effort
          </Link>
          <Link
            href={`/week/${date}?group=kids${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            aria-current={kidsOnly ? "true" : undefined}
            className={`btn whitespace-nowrap px-4 text-sm ${kidsOnly ? "bg-pink text-night" : "border-2 border-stone-300 bg-surface text-ink"}`}
          >
            <Icon name="heart" size={16} filled={kidsOnly} />
            Kid&apos;s Choice
          </Link>
        </div>
        <form className="mb-2">
          {filter && <input type="hidden" name="group" value={filter} />}
          <input name="q" defaultValue={q} placeholder="Search recipes" className="input" />
        </form>
        {recipes.length === 0 ? (
          <p className="text-stone-500">
            {q
              ? "No recipes match."
              : zeroOnly
                ? "No Zero Effort dinners yet. Tap Zero Effort on a recipe to keep it here."
                : kidsOnly
                  ? "No Kid's Choice meals yet. Tap Kid's Choice on a recipe to keep it here."
                : "No saved recipes yet. Paste a link above to start."}
          </p>
        ) : (
          <ul className="card divide-y divide-stone-100">
            {recipes.map((r) => (
              <li key={r.id}>
                <form action={pickRecipe}>
                  <input type="hidden" name="date" value={date} />
                  <input type="hidden" name="recipe_id" value={r.id} />
                  <button className="flex min-h-12 w-full items-center gap-2 px-4 py-3 text-left">
                    {r.favorite && <Icon name="star" size={16} filled label="Favorite" className="text-brand" />}
                    {r.zero_effort && <Icon name="bolt" size={16} filled label="Zero Effort" className="text-amber" />}
                    {r.kids_choice && <Icon name="heart" size={16} filled label="Kid's Choice" className="text-pink" />}
                    {r.title}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Or type a meal or item</h2>
        <form action={setFreeText} className="flex gap-2">
          <input type="hidden" name="date" value={date} />
          <input name="free_text" required placeholder="Garlic bread, Leftovers…" className="input" />
          <button className="btn-secondary">Add</button>
        </form>
      </section>
    </Page>
  );
}

/** One thing planned on the day, with its own Remove, servings and move. The others on the day aren't touched. */
function PlannedMealCard({ meal, date }: { meal: DayMeal; date: string }) {
  const title = meal.title ?? meal.free_text ?? "";
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="font-medium">{title}</p>
        <form action={clearMeal}>
          <input type="hidden" name="date" value={date} />
          <input type="hidden" name="meal_id" value={meal.id} />
          <button className="min-h-10 px-1 text-sm text-red-700" aria-label={`Remove ${title} from this day`}>
            Remove
          </button>
        </form>
      </div>

      {meal.recipe_id && (
        // Opens the recipe to cook from, with the ingredients already scaled to this meal's servings.
        <Link
          href={`/recipes/${meal.recipe_id}${meal.servings && meal.servings !== meal.makes ? `?servings=${meal.servings}` : ""}`}
          className="btn-primary mt-3 w-full"
        >
          <Icon name="pot" size={20} />
          Open recipe to cook
        </Link>
      )}

      {meal.recipe_id && (
        <div className="mt-4">
          <h3 className="mb-1 text-sm font-semibold">Servings</h3>
          {meal.makes ? (
            <>
              <p className="mb-2 text-sm text-stone-500">
                The recipe makes {meal.makes}. The grocery list buys for the number you set here.
              </p>
              <form action={setServingsForm} className="flex items-center gap-2">
                <input type="hidden" name="date" value={date} />
                <input type="hidden" name="meal_id" value={meal.id} />
                {(() => {
                  const n = meal.servings ?? meal.makes;
                  return (
                    <>
                      <button name="servings" value={Math.max(1, n - 1)} className="btn-secondary w-12" aria-label="Fewer servings">
                        −
                      </button>
                      <span className="w-20 text-center text-lg font-semibold">{n}</span>
                      <button name="servings" value={n + 1} className="btn-secondary w-12" aria-label="More servings">
                        +
                      </button>
                      {meal.servings && meal.servings !== meal.makes && (
                        /* Not name="reset": that hides the form's own reset(), which React calls after the action,
                           and the error left every button on the page dead. */
                        <button name="servings" value="recipe" className="ml-2 text-sm text-brand underline">
                          Back to {meal.makes}
                        </button>
                      )}
                    </>
                  );
                })()}
              </form>
            </>
          ) : (
            <p className="text-sm text-stone-500">
              To scale this meal, add how many it serves on the{" "}
              <Link href={`/recipes/${meal.recipe_id}/edit`} className="text-brand underline">
                recipe
              </Link>
              .
            </p>
          )}
        </div>
      )}

      <details className="mt-4">
        <summary className="min-h-10 cursor-pointer py-2 text-sm font-semibold">Move to another day</summary>
        <p className="mb-2 text-sm text-stone-500">It joins whatever is already planned on that day.</p>
        <form action={moveMealForm} className="grid grid-cols-3 gap-2">
          <input type="hidden" name="from" value={date} />
          <input type="hidden" name="meal_id" value={meal.id} />
          {weekDates(weekStart(date))
            .filter((d) => d !== date)
            .map((d) => (
              <button key={d} name="to" value={d} className="btn-secondary text-sm">
                {DAY_NAMES[dayOfWeek(d)].slice(0, 3)} {formatShortDate(d).split(" ")[1]}
              </button>
            ))}
        </form>
      </details>
    </div>
  );
}

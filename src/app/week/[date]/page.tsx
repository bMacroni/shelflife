import Link from "next/link";
import { Icon } from "@/components/Icon";
import { notFound } from "next/navigation";
import { Page } from "@/components/TabBar";
import { query, queryOne } from "@/lib/db";
import { requireHousehold } from "@/lib/household";
import { DAY_NAMES, dayOfWeek, formatShortDate, isValidDate, weekDates, weekStart } from "@/lib/week";
import { clearMeal, moveMealForm, pickRecipe, setFreeText, setServingsForm } from "../actions";

export default async function DayPage({
  params,
  searchParams,
}: {
  params: Promise<{ date: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const { date } = await params;
  const { q } = await searchParams;
  if (!isValidDate(date)) notFound();
  const { household } = await requireHousehold();
  const [meal, recipes] = await Promise.all([
    queryOne<{ free_text: string | null; title: string | null; recipe_id: string | null; servings: number | null; makes: number | null }>(
      `select m.free_text, r.title, r.id as recipe_id, m.servings, r.servings as makes
       from planned_meal m left join recipe r on r.id = m.recipe_id
       where m.household_id = $1 and m.date = $2`,
      [household.id, date],
    ),
    query<{ id: string; title: string; favorite: boolean }>(
      `select id, title, favorite from recipe
       where household_id = $1 and ($2::text is null or title ilike '%' || $2 || '%')
       order by favorite desc, created_at desc limit 30`,
      [household.id, q?.trim() || null],
    ),
  ]);
  const current = meal?.title ?? meal?.free_text;

  return (
    <Page
      title={`${DAY_NAMES[dayOfWeek(date)]}, ${formatShortDate(date)}`}
      action={
        <Link href={`/week?start=${weekStart(date)}`} className="text-brand">
          Done
        </Link>
      }
    >
      {current && (
        <div className="card mb-4 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="font-medium">{current}</p>
            <form action={clearMeal}>
              <input type="hidden" name="date" value={date} />
              <button className="text-sm text-red-700">Clear</button>
            </form>
          </div>
          {meal?.recipe_id && (
            // Opens the recipe to cook from, with the ingredients already scaled to this day's servings.
            <Link
              href={`/recipes/${meal.recipe_id}${meal.servings && meal.servings !== meal.makes ? `?servings=${meal.servings}` : ""}`}
              className="btn-primary mt-3 w-full"
            >
              <Icon name="pot" size={20} />
              Open recipe to cook
            </Link>
          )}
        </div>
      )}

      {meal?.recipe_id && (
        <section className="mb-6">
          <h2 className="mb-1 font-semibold">Servings</h2>
          {meal.makes ? (
            <>
              <p className="mb-2 text-sm text-stone-500">
                The recipe makes {meal.makes}. The grocery list buys for the number you set here.
              </p>
              <form action={setServingsForm} className="flex items-center gap-2">
                <input type="hidden" name="date" value={date} />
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
        </section>
      )}

      {current && (
        <section className="mb-6">
          <h2 className="mb-2 font-semibold">Move to another day</h2>
          <p className="mb-2 text-sm text-stone-500">If that day already has a meal, the two swap.</p>
          <form action={moveMealForm} className="grid grid-cols-3 gap-2">
            <input type="hidden" name="from" value={date} />
            {weekDates(weekStart(date))
              .filter((d) => d !== date)
              .map((d) => (
                <button key={d} name="to" value={d} className="btn-secondary text-sm">
                  {DAY_NAMES[dayOfWeek(d)].slice(0, 3)} {formatShortDate(d).split(" ")[1]}
                </button>
              ))}
          </form>
        </section>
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
        <form className="mb-2">
          <input name="q" defaultValue={q} placeholder="Search recipes" className="input" />
        </form>
        {recipes.length === 0 ? (
          <p className="text-stone-500">{q ? "No recipes match." : "No saved recipes yet. Paste a link above to start."}</p>
        ) : (
          <ul className="card divide-y divide-stone-100">
            {recipes.map((r) => (
              <li key={r.id}>
                <form action={pickRecipe}>
                  <input type="hidden" name="date" value={date} />
                  <input type="hidden" name="recipe_id" value={r.id} />
                  <button className="flex min-h-12 w-full items-center gap-2 px-4 py-3 text-left">
                    {r.favorite && <Icon name="star" size={16} filled label="Favorite" className="text-brand" />}
                    {r.title}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Or type a meal</h2>
        <form action={setFreeText} className="flex gap-2">
          <input type="hidden" name="date" value={date} />
          <input name="free_text" required placeholder="Leftovers, Tacos at Grandma's…" className="input" />
          <button className="btn-secondary">Save</button>
        </form>
      </section>
    </Page>
  );
}

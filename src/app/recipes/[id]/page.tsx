import Link from "next/link";
import { notFound } from "next/navigation";
import { Page } from "@/components/TabBar";
import { requireHousehold } from "@/lib/household";
import { getRecipe } from "@/lib/recipes";
import { addDays, DAY_NAMES, formatShortDate, todayIn, weekDates, weekStart } from "@/lib/week";
import { addToDay, deleteRecipe, toggleFavorite } from "../actions";

export default async function RecipeDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { household } = await requireHousehold();
  const recipe = await getRecipe(household.id, id);
  if (!recipe) notFound();
  const ingredients = recipe.ingredients;
  const thisWeek = weekStart(todayIn(household.time_zone));
  const days = [...weekDates(thisWeek), ...weekDates(addDays(thisWeek, 7))];

  let lastSection: string | null = null;

  return (
    <Page title={recipe.title}>
      {recipe.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={recipe.image_url} alt="" className="mb-4 aspect-[4/3] w-full rounded-2xl object-cover" />
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-stone-600">
        {recipe.servings && <span>Serves {recipe.servings}</span>}
        {recipe.prep_min && <span>· Prep {recipe.prep_min} min</span>}
        {recipe.cook_min && <span>· Cook {recipe.cook_min} min</span>}
      </div>
      <div className="mb-6 flex flex-wrap gap-2">
        <form action={toggleFavorite}>
          <input type="hidden" name="id" value={recipe.id} />
          <input type="hidden" name="favorite" value={String(recipe.favorite)} />
          <button className="btn-secondary">{recipe.favorite ? "★ Favorite" : "☆ Favorite"}</button>
        </form>
        <Link href={`/recipes/${recipe.id}/edit`} className="btn-secondary">
          Edit
        </Link>
        {recipe.source_url && (
          <a href={recipe.source_url} target="_blank" rel="noreferrer" className="btn-secondary">
            Open source
          </a>
        )}
      </div>

      <form action={addToDay} className="mb-6 flex gap-2">
        <input type="hidden" name="id" value={recipe.id} />
        <select name="date" className="input" defaultValue="">
          <option value="" disabled>
            Add to a day…
          </option>
          {days.map((d, i) => (
            <option key={d} value={d}>
              {DAY_NAMES[i % 7]} {formatShortDate(d)}
            </option>
          ))}
        </select>
        <button className="btn-primary">Add</button>
      </form>

      <h2 className="mb-2 text-lg font-semibold">Ingredients</h2>
      {ingredients.length === 0 ? (
        <p className="mb-6 text-stone-500">No ingredients saved. Open the source to check them.</p>
      ) : (
        <ul className="card mb-6 divide-y divide-stone-100">
          {ingredients.map((ing) => (
            <li key={ing.id} className="px-4 py-2">
              {ing.original_text}
            </li>
          ))}
        </ul>
      )}

      {recipe.steps.length > 0 && (
        <>
          <h2 className="mb-2 text-lg font-semibold">Steps</h2>
          <ol className="mb-6 list-decimal space-y-2 pl-5">
            {recipe.steps.map((step, i) => {
              const header = step.section && step.section !== lastSection ? step.section : null;
              lastSection = step.section;
              return (
                <li key={i}>
                  {header && <p className="-ml-5 mt-3 font-semibold">{header}</p>}
                  {step.text}
                </li>
              );
            })}
          </ol>
        </>
      )}

      <form action={deleteRecipe}>
        <input type="hidden" name="id" value={recipe.id} />
        <button className="text-sm text-red-700">Delete recipe</button>
      </form>
    </Page>
  );
}

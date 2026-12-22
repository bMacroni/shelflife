import Link from "next/link";
import { Icon } from "@/components/Icon";
import { notFound } from "next/navigation";
import { Page } from "@/components/TabBar";
import { requireHousehold } from "@/lib/household";
import { getRecipe } from "@/lib/recipes";
import { addDays, DAY_NAMES, formatShortDate, todayIn, weekDates, weekStart } from "@/lib/week";
import { addToDay, deleteRecipe, toggleFavorite, toggleKidsChoice, toggleZeroEffort } from "../actions";
import { ScaledIngredients } from "./ScaledIngredients";

export default async function RecipeDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ servings?: string }>;
}) {
  const { id } = await params;
  // Opened from a planned day: show the amounts for the servings set on that day.
  const planned = Math.round(Number((await searchParams).servings));
  const { household } = await requireHousehold();
  const recipe = await getRecipe(household.id, id);
  if (!recipe) notFound();
  const ingredients = recipe.ingredients;
  const thisWeek = weekStart(todayIn(household.time_zone));
  const days = [...weekDates(thisWeek), ...weekDates(addDays(thisWeek, 7))];

  let lastSection: string | null = null;

  return (
    <Page title={recipe.title} tone="coral">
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
          <button className="btn-secondary">
            <Icon name="star" size={18} filled={recipe.favorite} className={recipe.favorite ? "text-brand" : ""} />
            Favorite
          </button>
        </form>
        <form action={toggleZeroEffort}>
          <input type="hidden" name="id" value={recipe.id} />
          <input type="hidden" name="zero_effort" value={String(recipe.zero_effort)} />
          <button
            className={recipe.zero_effort ? "btn bg-amber text-night active:opacity-80" : "btn-secondary"}
            aria-pressed={recipe.zero_effort}
          >
            <Icon name="bolt" size={18} filled={recipe.zero_effort} />
            Zero Effort
          </button>
        </form>
        <form action={toggleKidsChoice}>
          <input type="hidden" name="id" value={recipe.id} />
          <input type="hidden" name="kids_choice" value={String(recipe.kids_choice)} />
          <button
            className={recipe.kids_choice ? "btn bg-pink text-night active:opacity-80" : "btn-secondary"}
            aria-pressed={recipe.kids_choice}
          >
            <Icon name="heart" size={18} filled={recipe.kids_choice} />
            Kid&apos;s Choice
          </button>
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

      {ingredients.length === 0 ? (
        <>
          <h2 className="mb-2 text-lg font-semibold">Ingredients</h2>
          <p className="mb-6 text-stone-500">No ingredients saved. Tap Edit to add them, or open the source to check them.</p>
        </>
      ) : (
        <ScaledIngredients
          recipeId={recipe.id}
          lines={ingredients.map((i) => ({ id: i.id, text: i.original_text, skip: i.skip }))}
          makes={recipe.servings}
          initialServings={Number.isFinite(planned) && planned >= 1 && planned <= 100 ? planned : undefined}
        />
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

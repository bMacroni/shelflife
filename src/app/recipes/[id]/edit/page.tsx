import { notFound } from "next/navigation";
import { Page } from "@/components/TabBar";
import { loadLayout, requireHousehold } from "@/lib/household";
import { getRecipe, ingredientPlacements } from "@/lib/recipes";
import { RecipeForm } from "../../import/RecipeForm";
import { IngredientPlaces } from "./IngredientPlaces";

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { household } = await requireHousehold();
  const [recipe, places, layout] = await Promise.all([
    getRecipe(household.id, id),
    ingredientPlacements(household.id, id),
    loadLayout(household.id),
  ]);
  if (!recipe) notFound();

  return (
    <Page title="Edit recipe" tone="coral">
      <RecipeForm
        recipeId={recipe.id}
        planDate=""
        editSteps
        preview={{
          source_url: recipe.source_url ?? "",
          title: recipe.title,
          image_url: recipe.image_url,
          servings: recipe.servings,
          prep_min: recipe.prep_min,
          cook_min: recipe.cook_min,
          ingredients: recipe.ingredients.map((i) => i.original_text),
          steps: recipe.steps,
          import_method: recipe.import_method,
          needs_review: recipe.needs_review,
          zero_effort: recipe.zero_effort,
          kids_choice: recipe.kids_choice,
          message: null,
        }}
      />
      {places.some((p) => p.item_id) && <IngredientPlaces recipeId={recipe.id} places={places} layout={layout} />}
    </Page>
  );
}

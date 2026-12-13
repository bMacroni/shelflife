import { Page } from "@/components/TabBar";
import { RecipeForm } from "../import/RecipeForm";

// UC-03: a family recipe with no link. Ingredients are read line by line, the same way an import reads them.
export default async function NewRecipePage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { date } = await searchParams;
  return (
    <Page title="Add a recipe" tone="coral">
      <RecipeForm
        planDate={date ?? ""}
        editSteps
        preview={{
          source_url: "",
          title: "",
          image_url: null,
          servings: null,
          prep_min: null,
          cook_min: null,
          ingredients: [],
          steps: [],
          import_method: "manual",
          needs_review: false,
          message: null,
        }}
      />
    </Page>
  );
}

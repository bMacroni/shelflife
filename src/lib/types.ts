// Row shapes for the tables in db/schema.sql.

export type Household = { id: string; name: string; time_zone: string; invite_code: string };
export type Member = { id: string; household_id: string; user_id: string; display_name: string };
export type Store = { id: string; household_id: string; name: string; sort: number; is_either: boolean };
export type Section = { id: string; household_id: string; name: string };
export type StoreSectionOrder = { store_id: string; section_id: string; position: number };

export type Item = {
  id: string;
  household_id: string;
  name: string;
  normalized_name: string;
  store_id: string | null;
  section_id: string | null;
  source: "memory" | "catalog" | "ai" | "unsorted";
  confirmed: boolean;
};

export type RecipeStepRow = { section: string | null; text: string };

export type Recipe = {
  id: string;
  household_id: string;
  title: string;
  source_url: string | null;
  image_url: string | null;
  servings: number | null;
  prep_min: number | null;
  cook_min: number | null;
  steps: RecipeStepRow[];
  import_method: "jsonld" | "microdata" | "ai" | "manual" | "link_only";
  needs_review: boolean;
  favorite: boolean;
  /** A low energy dinner, kept in the Zero Effort group. */
  zero_effort: boolean;
  /** A meal the kids like and eat, kept in the Kid's Choice group. */
  kids_choice: boolean;
};

export type RecipeIngredient = {
  id: string;
  recipe_id: string;
  position: number;
  original_text: string;
  quantity: number | null;
  unit: string | null;
  item_id: string | null;
  note: string | null;
  /** Turned off on the recipe: never goes on the shopping list. */
  skip: boolean;
};

export type PlannedMeal = {
  id: string;
  household_id: string;
  date: string;
  recipe_id: string | null;
  free_text: string | null;
  servings: number | null;
};

export type Staple = {
  id: string;
  household_id: string;
  item_id: string;
  quantity: number | null;
  unit: string | null;
  active: boolean;
  paused_until: string | null;
  every_n_weeks: number;
  start_week: string;
};

export type GroceryList = { id: string; household_id: string; week_start: string };

export type ListItem = {
  id: string;
  list_id: string;
  item_id: string;
  store_id: string | null;
  section_id: string | null;
  quantity_text: string;
  origin: "recipe" | "staple" | "one_off";
  checked: boolean;
  checked_by: string | null;
  have_it: boolean;
  sources: string[];
};

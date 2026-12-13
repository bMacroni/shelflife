// Build a week's grocery list from the meal plan and staples.
// Pure functions, so the rules are easy to test. The server action in app/list/actions.ts saves the result.

import { combineAmounts, formatAmounts, type Amount } from "./units";
import { addDays } from "./week";

export type PlanMeal = {
  id: string;
  servings: number | null; // servings planned for this day
  recipe: {
    servings: number | null; // servings the recipe makes
    ingredients: { item_id: string | null; quantity: number | null; unit: string | null }[];
  } | null;
};

export type PlanStaple = {
  item_id: string;
  quantity: number | null;
  unit: string | null;
  active: boolean;
  paused_until: string | null;
  every_n_weeks: number;
  start_week: string; // the first week it appeared (a Sunday)
};

export type DesiredLine = {
  item_id: string;
  origin: "recipe" | "staple";
  quantity_text: string;
  sources: string[]; // planned_meal ids
};

export type ExistingLine = {
  id: string;
  item_id: string;
  origin: "recipe" | "staple" | "one_off";
  quantity_text: string;
  sources: string[];
};

export function stapleDueThisWeek(s: PlanStaple, week: string): boolean {
  if (!s.active) return false;
  if (s.paused_until && s.paused_until >= week) return false;
  const n = Math.max(1, s.every_n_weeks || 1);
  if (n === 1) return true;
  if (week < s.start_week) return false;
  const weeks = Math.round((Date.parse(week) - Date.parse(s.start_week)) / (7 * 86400000));
  return weeks % n === 0;
}

export function buildDesiredLines(meals: PlanMeal[], staples: PlanStaple[], week: string): DesiredLine[] {
  const byItem = new Map<string, { amounts: Amount[]; sources: Set<string>; fromRecipe: boolean }>();
  const entry = (itemId: string) => {
    let e = byItem.get(itemId);
    if (!e) {
      e = { amounts: [], sources: new Set(), fromRecipe: false };
      byItem.set(itemId, e);
    }
    return e;
  };

  for (const meal of meals) {
    if (!meal.recipe) continue; // free-text meals add nothing
    const scale =
      meal.servings && meal.recipe.servings && meal.recipe.servings > 0 ? meal.servings / meal.recipe.servings : 1;
    for (const ing of meal.recipe.ingredients) {
      if (!ing.item_id) continue;
      const e = entry(ing.item_id);
      e.fromRecipe = true;
      e.sources.add(meal.id);
      e.amounts.push({ quantity: ing.quantity === null ? null : ing.quantity * scale, unit: ing.unit });
    }
  }

  for (const s of staples) {
    if (!stapleDueThisWeek(s, week)) continue;
    const e = entry(s.item_id);
    e.amounts.push({ quantity: s.quantity, unit: s.unit });
  }

  return [...byItem.entries()].map(([item_id, e]) => ({
    item_id,
    origin: e.fromRecipe ? "recipe" : "staple",
    quantity_text: formatAmounts(combineAmounts(e.amounts)),
    sources: [...e.sources].sort(),
  }));
}

export type ListChanges = {
  inserts: DesiredLine[];
  updates: { id: string; origin: ExistingLine["origin"]; quantity_text: string; sources: string[] }[];
  deletes: string[];
};

/**
 * Compare what the list should hold with what it holds now.
 * Rows are matched by item, so check-offs and "have it" marks survive a rebuild.
 * One-off items are never removed by a rebuild.
 */
export function planListChanges(existing: ExistingLine[], desired: DesiredLine[]): ListChanges {
  const desiredByItem = new Map(desired.map((d) => [d.item_id, d]));
  const existingItems = new Set(existing.map((e) => e.item_id));
  const changes: ListChanges = { inserts: [], updates: [], deletes: [] };

  for (const row of existing) {
    const want = desiredByItem.get(row.item_id);
    if (!want) {
      if (row.origin !== "one_off") changes.deletes.push(row.id);
      continue;
    }
    const origin = row.origin === "one_off" ? "one_off" : want.origin;
    const same =
      origin === row.origin &&
      want.quantity_text === row.quantity_text &&
      JSON.stringify(want.sources) === JSON.stringify([...row.sources].sort());
    if (!same) changes.updates.push({ id: row.id, origin, quantity_text: want.quantity_text, sources: want.sources });
  }

  for (const d of desired) if (!existingItems.has(d.item_id)) changes.inserts.push(d);
  return changes;
}

/** Sunday of the week after `week`. */
export function nextWeek(week: string): string {
  return addDays(week, 7);
}

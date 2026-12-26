// The Shelf Life connector's tools. Every one works on the signed-in person's household only.

import { query, queryOne } from "../db";
import { cleanUrl } from "../fetch-page";
import { groupByStore } from "../grouping";
import { readRecipeFromLink } from "../import-recipe";
import { parseIngredientLine } from "../ingredient-parser";
import { resolveItems } from "../items";
import { addOneOffLine, ensureList, loadListScreen, rebuildList, setLineChecked, setLineHaveIt } from "../list";
import { addMeal, loadDayMeals, moveMeal, removeMeal, setServings } from "../plan";
import { findRecipeByUrl, getRecipe, listRecipes, saveRecipe, setFavorite, setKidsChoice, setZeroEffort, type RecipeGroup } from "../recipes";
import { stepsFromLines } from "../recipe-text";
import { addSupplyToList, listSupplies, setSupply } from "../supplies";
import { describeDue } from "../supply-pace";
import { getTemplate, listTemplates, loadTemplateIntoWeek } from "../templates";
import { formatAmount } from "../units";
import { addDays, DAY_NAMES, dayOfWeek, isValidDate, listWeekFor, todayIn, weekStart } from "../week";
import type { User } from "../auth";
import type { Household } from "../types";
import { bool, int, str, strList, ToolError, uuid, uuidList, type Tool } from "./protocol";

export type McpContext = { user: User; household: Household; displayName: string };

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const ADD = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const EDIT = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const GROUPS: RecipeGroup[] = ["all", "favorites", "zero_effort", "kids_choice"];

/** A date argument: YYYY-MM-DD, or "today" / "tomorrow" in the household's time zone. */
function dateArg(args: Record<string, unknown>, key: string, ctx: McpContext, fallbackToday = false): string {
  const raw = str(args, key, { required: !fallbackToday });
  const today = todayIn(ctx.household.time_zone);
  if (!raw) return today;
  const lower = raw.toLowerCase();
  if (lower === "today") return today;
  if (lower === "tomorrow") return addDays(today, 1);
  if (lower === "yesterday") return addDays(today, -1);
  if (!isValidDate(raw)) throw new ToolError(`"${key}" must be a date like 2026-12-28.`);
  return raw;
}

const dateProp = (what: string) => ({
  type: "string",
  description: `${what} As YYYY-MM-DD, or "today" or "tomorrow".`,
});

function dayLabel(date: string) {
  return `${DAY_NAMES[dayOfWeek(date)]} ${date}`;
}

type DayMealOut = { meal_id: string; title: string; kind: "recipe" | "typed"; recipe_id: string | null; servings: number | null };

function toDayMeal(m: { id: string; free_text: string | null; title: string | null; recipe_id: string | null; servings: number | null; makes?: number | null }): DayMealOut {
  return {
    meal_id: m.id,
    title: m.title ?? m.free_text ?? "",
    kind: m.recipe_id ? "recipe" : "typed",
    recipe_id: m.recipe_id,
    servings: m.servings ?? m.makes ?? null,
  };
}

async function weekPlan(ctx: McpContext, anyDate: string) {
  const start = weekStart(anyDate);
  const rows = await query<{ id: string; date: string; free_text: string | null; title: string | null; recipe_id: string | null; servings: number | null; makes: number | null }>(
    `select m.id, m.date::text as date, m.free_text, r.title, r.id as recipe_id, m.servings, r.servings as makes
     from planned_meal m left join recipe r on r.id = m.recipe_id and r.household_id = m.household_id
     where m.household_id = $1 and m.date between $2 and $3
     order by m.date, m.position, m.id`,
    [ctx.household.id, start, addDays(start, 6)],
  );
  return {
    today: todayIn(ctx.household.time_zone),
    week_start: start,
    days: Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i);
      return { date, day: DAY_NAMES[i], meals: rows.filter((r) => r.date === date).map(toDayMeal) };
    }),
  };
}

async function dayPlan(ctx: McpContext, date: string) {
  return { date, day: DAY_NAMES[dayOfWeek(date)], meals: (await loadDayMeals(ctx.household.id, date)).map(toDayMeal) };
}

async function ownedMealDate(ctx: McpContext, mealId: string): Promise<string> {
  const row = await queryOne<{ date: string }>("select date::text as date from planned_meal where id = $1 and household_id = $2", [
    mealId,
    ctx.household.id,
  ]);
  if (!row) throw new ToolError("That planned meal isn't in Shelf Life any more. Check the week with get_week_plan.");
  return row.date;
}

async function ownedRecipe(ctx: McpContext, recipeId: string) {
  const row = await queryOne<{ id: string; title: string }>("select id, title from recipe where id = $1 and household_id = $2", [
    recipeId,
    ctx.household.id,
  ]);
  if (!row) throw new ToolError("No recipe with that id. Find it with search_recipes.");
  return row;
}

/** The grocery list as the List tab shows it: rebuilt from the plan and staples, grouped by store and section. */
async function groceryList(ctx: McpContext, week: string, includeDone: boolean) {
  const currentWeek = listWeekFor(todayIn(ctx.household.time_zone));
  const list = await ensureList(ctx.household.id, week);
  const meals = await rebuildList(ctx.household.id, list, { carryForward: week === currentWeek });
  const { lines, layout } = await loadListScreen(ctx.household.id, list);
  const mealTitle = new Map(meals.map((m) => [m.id, m.recipe?.title ?? m.free_text ?? ""]));
  const shown = includeDone ? lines : lines.filter((l) => !l.checked && !l.have_it);
  const out = (l: (typeof lines)[number]) => ({
    line_id: l.id,
    item: l.item.name,
    quantity: l.quantity_text || null,
    from: l.origin === "recipe" ? "recipe" : l.origin === "staple" ? "staple" : "added",
    for_meals: l.origin === "recipe" ? [...new Set(l.sources.map((s) => mealTitle.get(s)).filter(Boolean))] : undefined,
    ...(includeDone ? { status: l.checked ? "bought" : l.have_it ? "have_it" : "needed" } : {}),
  });
  const grouped = groupByStore(shown, layout);
  return {
    week_start: week,
    is_current_list: week === currentWeek,
    items_left: lines.filter((l) => !l.checked && !l.have_it).length,
    stores: grouped.stores.map((s) => ({
      store: s.name,
      sections: s.sections.map((g) => ({ section: g.name, items: g.lines.map(out) })),
    })),
    unsorted: grouped.unsorted.map(out),
  };
}

function listWeekArg(args: Record<string, unknown>, ctx: McpContext): string {
  const raw = str(args, "week");
  if (!raw) return listWeekFor(todayIn(ctx.household.time_zone));
  if (!isValidDate(raw)) throw new ToolError(`"week" must be a date like 2026-12-28.`);
  return weekStart(raw);
}

async function findItemByName(ctx: McpContext, name: string) {
  const parsed = parseIngredientLine(name);
  const item = (await resolveItems(ctx.household.id, [parsed.normalized_name])).get(parsed.normalized_name);
  if (!item) throw new ToolError(`Couldn't make sense of "${name}" as a grocery item.`);
  return { item, parsed };
}

export const TOOLS: Tool<McpContext>[] = [
  {
    name: "get_week_plan",
    title: "Get the week's meal plan",
    description:
      "The meal plan for one week (Sunday to Saturday): each day's planned recipes and typed meals, with ids. Also gives today's date in the household's time zone. Leave date out for this week.",
    inputSchema: { type: "object", properties: { date: dateProp("Any day in the week to show.") } },
    annotations: RO,
    run: (args, ctx) => weekPlan(ctx, dateArg(args, "date", ctx, true)),
  },
  {
    name: "plan_meal",
    title: "Add a meal to a day",
    description:
      "Add a saved recipe (recipe_id) or a typed meal (text, like 'Leftovers' or 'Pizza night') to a day. It goes after whatever is already planned that day; nothing is replaced. Recipe ingredients go on that week's grocery list.",
    inputSchema: {
      type: "object",
      properties: {
        date: dateProp("The day."),
        recipe_id: { type: "string", description: "A recipe id from search_recipes." },
        text: { type: "string", description: "A typed meal, when it isn't a saved recipe." },
        servings: { type: "integer", minimum: 1, maximum: 100, description: "How many servings to make, if not what the recipe makes." },
      },
      required: ["date"],
    },
    annotations: ADD,
    run: async (args, ctx) => {
      const date = dateArg(args, "date", ctx);
      const recipeId = str(args, "recipe_id");
      const text = str(args, "text", { max: 200 });
      if (!recipeId === !text) throw new ToolError('Send either "recipe_id" or "text".');
      if (recipeId) await ownedRecipe(ctx, uuid(args, "recipe_id"));
      await addMeal(ctx.household.id, date, { recipe_id: recipeId, free_text: recipeId ? null : text });
      const servings = int(args, "servings", 1, 100);
      const day = await dayPlan(ctx, date);
      if (servings && recipeId) {
        const added = day.meals[day.meals.length - 1];
        if (added) await setServings(ctx.household.id, added.meal_id, servings);
        if (added) added.servings = servings;
      }
      return { planned: dayLabel(date), day };
    },
  },
  {
    name: "remove_planned_meal",
    title: "Take a meal off a day",
    description: "Take one planned meal off its day, by meal_id from get_week_plan. Anything else on that day stays. The recipe itself is kept.",
    inputSchema: { type: "object", properties: { meal_id: { type: "string" } }, required: ["meal_id"] },
    annotations: { ...EDIT, destructiveHint: true },
    run: async (args, ctx) => {
      const id = uuid(args, "meal_id");
      const date = await ownedMealDate(ctx, id);
      await removeMeal(ctx.household.id, id);
      return { removed_from: dayLabel(date), day: await dayPlan(ctx, date) };
    },
  },
  {
    name: "move_planned_meal",
    title: "Move a meal to another day",
    description: "Move one planned meal (meal_id from get_week_plan) to another day. It joins whatever is planned there.",
    inputSchema: {
      type: "object",
      properties: { meal_id: { type: "string" }, date: dateProp("The day to move it to.") },
      required: ["meal_id", "date"],
    },
    annotations: EDIT,
    run: async (args, ctx) => {
      const id = uuid(args, "meal_id");
      const to = dateArg(args, "date", ctx);
      const from = await ownedMealDate(ctx, id);
      await moveMeal(ctx.household.id, id, to);
      return { moved: `${dayLabel(from)} to ${dayLabel(to)}`, day: await dayPlan(ctx, to) };
    },
  },
  {
    name: "search_recipes",
    title: "Search saved recipes",
    description:
      "Find saved recipes by words in the title, or list a group: favorites, zero_effort (low energy dinners) or kids_choice (meals the kids like and eat). Leave query out to list them all.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Words in the recipe title." },
        group: { type: "string", enum: GROUPS, description: "Which group to look in. Default all." },
        limit: { type: "integer", minimum: 1, maximum: 200, description: "Most to return. Default 50." },
      },
    },
    annotations: RO,
    run: async (args, ctx) => {
      const group = (str(args, "group") ?? "all") as RecipeGroup;
      if (!GROUPS.includes(group)) throw new ToolError(`"group" must be one of ${GROUPS.join(", ")}.`);
      const rows = await listRecipes(ctx.household.id, {
        search: str(args, "query", { max: 100 }) ?? undefined,
        group,
        limit: int(args, "limit", 1, 200) ?? 50,
      });
      return {
        count: rows.length,
        recipes: rows.map((r) => ({
          recipe_id: r.id,
          title: r.title,
          favorite: r.favorite,
          zero_effort: r.zero_effort,
          kids_choice: r.kids_choice,
          needs_review: r.needs_review,
        })),
      };
    },
  },
  {
    name: "get_recipe",
    title: "Read a recipe",
    description: "A saved recipe's ingredients, steps, servings, times and link, by recipe_id. Ingredients turned off in the app are marked and stay off the grocery list.",
    inputSchema: { type: "object", properties: { recipe_id: { type: "string" } }, required: ["recipe_id"] },
    annotations: RO,
    run: async (args, ctx) => {
      const r = await getRecipe(ctx.household.id, uuid(args, "recipe_id"));
      if (!r) throw new ToolError("No recipe with that id. Find it with search_recipes.");
      return {
        recipe_id: r.id,
        title: r.title,
        source_url: r.source_url,
        servings: r.servings,
        prep_min: r.prep_min,
        cook_min: r.cook_min,
        favorite: r.favorite,
        zero_effort: r.zero_effort,
        kids_choice: r.kids_choice,
        needs_review: r.needs_review,
        ingredients: r.ingredients.map((i) => (i.skip ? `${i.original_text} (turned off, not on the list)` : i.original_text)),
        steps: r.steps.map((s) => (s.section ? `${s.section}: ${s.text}` : s.text)),
      };
    },
  },
  {
    name: "add_recipe_from_link",
    title: "Save a recipe from a link",
    description:
      "Save a recipe by its web link. Shelf Life reads the recipe from the page. If the site blocks it or the page has no recipe, nothing is saved and you get the reason: then read the recipe another way and save it with add_recipe. A link that's already saved returns the saved recipe instead of a copy.",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "The recipe's web address." },
        zero_effort: { type: "boolean", description: "Put it in Zero Effort (low energy dinners)." },
        kids_choice: { type: "boolean", description: "Put it in Kid's Choice." },
        plan_date: dateProp("Also plan it on this day (optional)."),
      },
      required: ["url"],
    },
    annotations: { ...ADD, openWorldHint: true },
    run: async (args, ctx) => {
      let url: string;
      try {
        url = cleanUrl(str(args, "url", { required: true })!);
      } catch {
        throw new ToolError("That doesn't look like a web link.");
      }
      const planDate = args.plan_date ? dateArg(args, "plan_date", ctx) : null;
      const zero = bool(args, "zero_effort") ?? false;
      const kids = bool(args, "kids_choice") ?? false;

      const existing = await findRecipeByUrl(ctx.household.id, url);
      let id = existing;
      let note = "Already saved, so nothing new was added.";
      if (existing) {
        if (zero) await setZeroEffort(ctx.household.id, existing, true);
        if (kids) await setKidsChoice(ctx.household.id, existing, true);
      } else {
        const read = await readRecipeFromLink(url);
        if (read.kind === "link_only") {
          throw new ToolError(
            `Nothing saved. ${read.reason} If you can read the recipe some other way (or the person pastes it), save it with add_recipe and source_url set to this link.`,
          );
        }
        const r = read.recipe;
        id = await saveRecipe(ctx.household.id, {
          title: r.title || "Untitled recipe",
          source_url: url,
          image_url: read.image_url,
          servings: r.servings,
          prep_min: r.prep_min,
          cook_min: r.cook_min,
          steps: r.steps,
          import_method: read.method,
          needs_review: read.needs_review || r.ingredients.length === 0,
          zero_effort: zero,
          kids_choice: kids,
          ingredient_lines: r.ingredients,
        });
        note = read.needs_review ? "Saved. AI read this page, so check the ingredients." : "Saved.";
      }
      if (planDate) await addMeal(ctx.household.id, planDate, { recipe_id: id, free_text: null });
      const saved = await getRecipe(ctx.household.id, id!);
      return {
        note,
        recipe_id: id,
        title: saved?.title,
        servings: saved?.servings,
        ingredients: saved?.ingredients.map((i) => i.original_text) ?? [],
        planned_on: planDate ? dayLabel(planDate) : null,
      };
    },
  },
  {
    name: "add_recipe",
    title: "Save a recipe",
    description:
      "Save a recipe from its parts, for one that's pasted, typed, photographed or read from a page Shelf Life can't open. Give each ingredient as one line with its amount, like '2 cups flour'. The ingredients are placed in stores and sections for the grocery list.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        ingredients: { type: "array", items: { type: "string" }, description: "One ingredient per entry, with amounts." },
        steps: { type: "array", items: { type: "string" }, description: "One step per entry, in order." },
        servings: { type: "integer", minimum: 1, maximum: 100 },
        prep_min: { type: "integer", minimum: 0, maximum: 2000 },
        cook_min: { type: "integer", minimum: 0, maximum: 2000 },
        source_url: { type: "string", description: "Where it came from, if it has a link." },
        zero_effort: { type: "boolean" },
        kids_choice: { type: "boolean" },
        plan_date: dateProp("Also plan it on this day (optional)."),
      },
      required: ["title", "ingredients"],
    },
    annotations: ADD,
    run: async (args, ctx) => {
      const title = str(args, "title", { required: true, max: 200 })!;
      const ingredients = strList(args, "ingredients", { max: 100 });
      const steps = stepsFromLines(strList(args, "steps", { max: 100 }));
      let sourceUrl: string | null = null;
      const rawUrl = str(args, "source_url");
      if (rawUrl) {
        try {
          sourceUrl = cleanUrl(rawUrl);
        } catch {
          throw new ToolError('"source_url" doesn\'t look like a web link.');
        }
      }
      const planDate = args.plan_date ? dateArg(args, "plan_date", ctx) : null;
      const existing = sourceUrl ? await findRecipeByUrl(ctx.household.id, sourceUrl) : null;
      const id = await saveRecipe(ctx.household.id, {
        title,
        source_url: sourceUrl,
        image_url: null,
        servings: int(args, "servings", 1, 100),
        prep_min: int(args, "prep_min", 0, 2000),
        cook_min: int(args, "cook_min", 0, 2000),
        steps,
        import_method: "manual",
        needs_review: ingredients.length === 0,
        zero_effort: bool(args, "zero_effort") ?? false,
        kids_choice: bool(args, "kids_choice") ?? false,
        ingredient_lines: ingredients,
      });
      if (planDate) await addMeal(ctx.household.id, planDate, { recipe_id: id, free_text: null });
      return {
        note: existing ? "A recipe with this link was already saved, so nothing new was added." : "Saved.",
        recipe_id: id,
        title: existing ? (await ownedRecipe(ctx, id)).title : title,
        planned_on: planDate ? dayLabel(planDate) : null,
      };
    },
  },
  {
    name: "set_recipe_groups",
    title: "Change a recipe's groups",
    description: "Mark or unmark a recipe as a favorite, Zero Effort (low energy dinner) or Kid's Choice. Only the groups you send change.",
    inputSchema: {
      type: "object",
      properties: {
        recipe_id: { type: "string" },
        favorite: { type: "boolean" },
        zero_effort: { type: "boolean" },
        kids_choice: { type: "boolean" },
      },
      required: ["recipe_id"],
    },
    annotations: EDIT,
    run: async (args, ctx) => {
      const recipe = await ownedRecipe(ctx, uuid(args, "recipe_id"));
      const favorite = bool(args, "favorite");
      const zero = bool(args, "zero_effort");
      const kids = bool(args, "kids_choice");
      if (favorite === null && zero === null && kids === null) throw new ToolError("Send at least one of favorite, zero_effort or kids_choice.");
      if (favorite !== null) await setFavorite(ctx.household.id, recipe.id, favorite);
      if (zero !== null) await setZeroEffort(ctx.household.id, recipe.id, zero);
      if (kids !== null) await setKidsChoice(ctx.household.id, recipe.id, kids);
      const r = await queryOne<{ favorite: boolean; zero_effort: boolean; kids_choice: boolean }>(
        "select favorite, zero_effort, kids_choice from recipe where id = $1",
        [recipe.id],
      );
      return { recipe_id: recipe.id, title: recipe.title, ...r };
    },
  },
  {
    name: "get_grocery_list",
    title: "Get the grocery list",
    description:
      "The grocery list for a week, grouped by store and section in walking order, with line ids. Built from that week's planned recipes, the weekly staples and items added by hand. By default only what's still needed; set include_done to also see items bought or marked 'have it'. Leave week out for the list being shopped now (it switches to next week's on Saturday).",
    inputSchema: {
      type: "object",
      properties: {
        week: { type: "string", description: "Any day in the plan week, YYYY-MM-DD. Default: the current list." },
        include_done: { type: "boolean" },
      },
    },
    annotations: { ...RO, idempotentHint: true },
    run: (args, ctx) => groceryList(ctx, listWeekArg(args, ctx), bool(args, "include_done") ?? false),
  },
  {
    name: "add_to_grocery_list",
    title: "Add items to the grocery list",
    description:
      "Add one or more items to a week's grocery list for that week only, like 'birthday candles' or '2 lb ground beef'. Each lands in the store and section Shelf Life remembers for it. For things bought every week, the household uses staples in the app instead.",
    inputSchema: {
      type: "object",
      properties: {
        items: { type: "array", items: { type: "string" }, description: "One item per entry, with an amount if it matters." },
        week: { type: "string", description: "Any day in the plan week, YYYY-MM-DD. Default: the current list." },
      },
      required: ["items"],
    },
    annotations: ADD,
    run: async (args, ctx) => {
      const texts = strList(args, "items", { required: true, max: 50 });
      const week = listWeekArg(args, ctx);
      const parsed = texts.map(parseIngredientLine).filter((p) => p.normalized_name);
      if (parsed.length === 0) throw new ToolError("Couldn't make sense of those as grocery items.");
      const items = await resolveItems(ctx.household.id, parsed.map((p) => p.normalized_name));
      const added: string[] = [];
      for (const p of parsed) {
        const item = items.get(p.normalized_name);
        if (!item) continue;
        await addOneOffLine(ctx.household.id, week, item, formatAmount({ quantity: p.quantity, unit: p.unit }));
        added.push(item.name);
      }
      return { week_start: week, added };
    },
  },
  {
    name: "update_grocery_items",
    title: "Check off grocery items",
    description:
      "Change items on the grocery list by line_id from get_grocery_list: 'bought' checks them off, 'have_it' means already at home so skip it this week, 'needed' puts them back.",
    inputSchema: {
      type: "object",
      properties: {
        line_ids: { type: "array", items: { type: "string" } },
        status: { type: "string", enum: ["bought", "have_it", "needed"] },
      },
      required: ["line_ids", "status"],
    },
    annotations: EDIT,
    run: async (args, ctx) => {
      const ids = uuidList(args, "line_ids");
      const status = str(args, "status", { required: true });
      if (status !== "bought" && status !== "have_it" && status !== "needed") {
        throw new ToolError('"status" must be bought, have_it or needed.');
      }
      const owned = await query<{ id: string; name: string }>(
        `select li.id, i.name from list_item li join item i on i.id = li.item_id join grocery_list g on g.id = li.list_id
         where g.household_id = $1 and li.id = any($2::uuid[])`,
        [ctx.household.id, ids],
      );
      for (const line of owned) {
        await setLineChecked(ctx.household.id, line.id, status === "bought", ctx.user.id);
        await setLineHaveIt(ctx.household.id, line.id, status === "have_it");
      }
      const missing = ids.length - owned.length;
      return {
        status,
        changed: owned.map((l) => l.name),
        ...(missing ? { not_found: `${missing} line id(s) weren't on this household's lists. Get fresh ids with get_grocery_list.` } : {}),
      };
    },
  },
  {
    name: "list_household_supplies",
    title: "List household supplies",
    description:
      "The household supplies Shelf Life tracks (diapers, wipes, dish soap and the like), bought only when they run low. Shows which are on this week's list and which are probably due, from how often they've been bought.",
    inputSchema: { type: "object", properties: {} },
    annotations: RO,
    run: async (_args, ctx) => {
      const week = listWeekFor(todayIn(ctx.household.time_zone));
      const rows = await listSupplies(ctx.household.id, week);
      return {
        list_week: week,
        supplies: rows.map((s) => ({
          item: s.item.name,
          on_this_weeks_list: s.line ? (s.line.checked ? "bought" : s.line.have_it ? "have_it" : "needed") : "no",
          probably_due: s.suggest,
          pace: describeDue(s.pace),
        })),
      };
    },
  },
  {
    name: "mark_running_low",
    title: "Mark a supply as running low",
    description:
      "Something at home is running low (like 'diapers' or 'trash bags'): put it on this week's grocery list as a household supply. If Shelf Life isn't tracking it yet, it starts tracking it.",
    inputSchema: {
      type: "object",
      properties: { items: { type: "array", items: { type: "string" }, description: "One supply per entry." } },
      required: ["items"],
    },
    annotations: ADD,
    run: async (args, ctx) => {
      const week = listWeekFor(todayIn(ctx.household.time_zone));
      const added: string[] = [];
      for (const name of strList(args, "items", { required: true, max: 20 })) {
        const { item } = await findItemByName(ctx, name);
        await setSupply(ctx.household.id, item.id, true);
        await addSupplyToList(ctx.household.id, week, item.id);
        added.push(item.name);
      }
      return { list_week: week, added_to_list: added };
    },
  },
  {
    name: "list_week_templates",
    title: "List week templates",
    description: "The household's saved week templates (a week of meals to reuse), with how many meals each holds.",
    inputSchema: { type: "object", properties: {} },
    annotations: RO,
    run: async (_args, ctx) => {
      const rows = await listTemplates(ctx.household.id);
      return {
        templates: rows.map((t) => ({
          template_id: t.id,
          name: t.name,
          meals: t.meals,
          days: [...new Set(t.days)].sort().map((d) => DAY_NAMES[d]),
        })),
      };
    },
  },
  {
    name: "load_week_template",
    title: "Load a week template",
    description:
      "Put a week template's meals into a week. mode 'fill' (default) only fills days with nothing planned. mode 'replace' first clears everything planned that week, so ask the person before using it.",
    inputSchema: {
      type: "object",
      properties: {
        template_id: { type: "string" },
        week: { type: "string", description: "Any day in the week to fill, YYYY-MM-DD." },
        mode: { type: "string", enum: ["fill", "replace"] },
      },
      required: ["template_id", "week"],
    },
    annotations: { ...ADD, destructiveHint: true },
    run: async (args, ctx) => {
      const id = uuid(args, "template_id");
      const start = weekStart(dateArg(args, "week", ctx));
      const mode = str(args, "mode") === "replace" ? "replace" : "fill";
      const template = await getTemplate(ctx.household.id, id);
      if (!template) throw new ToolError("No week template with that id. See list_week_templates.");
      const loaded = await loadTemplateIntoWeek(ctx.household.id, id, start, mode);
      return { template: template.name, mode, meals_added: loaded, week: await weekPlan(ctx, start) };
    },
  },
];

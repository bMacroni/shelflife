// Read-only view for the life dashboard: tonight's dinner and the grocery items still left.
// Nothing here writes to the database. The list is worked out in memory the same way the
// List tab rebuilds it, so the answer is current even if nobody has opened the List tab lately.

import { createHash, timingSafeEqual } from "node:crypto";
import { query, queryOne } from "./db";
import { groupByStore } from "./grouping";
import { loadLayout } from "./household";
import { buildDesiredLines, planListChanges, type DesiredLine, type PlanStaple } from "./list-builder";
import { loadWeekMeals } from "./list";
import { addDays, listWeekFor, todayIn } from "./week";
import type { Household } from "./types";

export const DASHBOARD_KEY_ENV = "SHELFLIFE_DASHBOARD_KEY";
export const DASHBOARD_HOUSEHOLD_ENV = "SHELFLIFE_DASHBOARD_HOUSEHOLD_ID";
const MIN_KEY_LENGTH = 32;

/**
 * Checks an Authorization header against the configured key.
 * "unset": the key isn't configured (or is too short to be safe), so the API stays off.
 * "denied": missing or wrong key. "ok": matches.
 */
export function checkDashboardKey(authorization: string | null, configured: string | undefined): "ok" | "denied" | "unset" {
  const expected = configured?.trim();
  if (!expected || expected.length < MIN_KEY_LENGTH) return "unset";
  const match = /^Bearer\s+(.+)$/i.exec(authorization?.trim() ?? "");
  if (!match) return "denied";
  // Compare fixed-length digests so the check takes the same time whatever was sent.
  const a = createHash("sha256").update(match[1].trim()).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b) ? "ok" : "denied";
}

export type ProjectedLine = {
  id: string;
  item_id: string;
  name: string;
  store_id: string | null;
  section_id: string | null;
  quantity_text: string;
  origin: "recipe" | "staple" | "one_off";
  checked: boolean;
  have_it: boolean;
  sources: string[];
};

type ItemInfo = { name: string; store_id: string | null; section_id: string | null };

/**
 * What the list holds after a rebuild, without saving anything.
 * Mirrors rebuildList: last week's open one-offs come over first, then recipe and staple
 * lines are matched to the plan. Check-offs and "have it" marks are kept as they are.
 */
export function projectListLines(
  existing: ProjectedLine[],
  carried: ProjectedLine[],
  desired: DesiredLine[],
  items: Map<string, ItemInfo>,
): ProjectedLine[] {
  const have = new Set(existing.map((l) => l.item_id));
  const start = [
    ...existing,
    ...carried
      .filter((c) => !have.has(c.item_id))
      .map((c) => ({ ...c, id: `carried:${c.item_id}`, origin: "one_off" as const, checked: false, have_it: false, sources: [] })),
  ];
  const changes = planListChanges(start, desired);
  const deleted = new Set(changes.deletes);
  const updates = new Map(changes.updates.map((u) => [u.id, u]));

  const lines = start
    .filter((l) => !deleted.has(l.id))
    .map((l) => {
      const u = updates.get(l.id);
      return u ? { ...l, origin: u.origin, quantity_text: u.quantity_text, sources: u.sources } : l;
    });
  for (const d of changes.inserts) {
    const item = items.get(d.item_id);
    if (!item) continue; // the rebuild skips items that aren't the household's
    lines.push({
      id: `new:${d.item_id}`,
      item_id: d.item_id,
      name: item.name,
      store_id: item.store_id,
      section_id: item.section_id,
      quantity_text: d.quantity_text,
      origin: d.origin,
      checked: false,
      have_it: false,
      sources: d.sources,
    });
  }
  return lines;
}

/** The one household the dashboard may read: the configured id, or the only household there is. */
export async function dashboardHousehold(configuredId: string | undefined): Promise<Household | null> {
  const id = configuredId?.trim();
  if (id) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    return queryOne<Household>("select id, name, time_zone, invite_code from household where id = $1", [id]);
  }
  const rows = await query<Household>("select id, name, time_zone, invite_code from household limit 2");
  return rows.length === 1 ? rows[0] : null;
}

const LINE_COLUMNS = `li.id, li.item_id, i.name, li.store_id, li.section_id, li.quantity_text, li.origin,
  li.checked, li.have_it, li.sources`;

async function loadProjectedList(householdId: string, week: string): Promise<ProjectedLine[]> {
  const [existing, carried, meals, ingredients, staples] = await Promise.all([
    query<ProjectedLine>(
      `select ${LINE_COLUMNS} from list_item li join item i on i.id = li.item_id
       join grocery_list g on g.id = li.list_id
       where g.household_id = $1 and g.week_start = $2`,
      [householdId, week],
    ),
    query<ProjectedLine>(
      `select ${LINE_COLUMNS} from list_item li join item i on i.id = li.item_id
       join grocery_list g on g.id = li.list_id
       where g.household_id = $1 and g.week_start = $2::date - 7
         and li.origin = 'one_off' and not li.checked and not li.have_it`,
      [householdId, week],
    ),
    loadWeekMeals(householdId, week),
    query<{ recipe_id: string; item_id: string | null; quantity: number | null; unit: string | null }>(
      `select i.recipe_id, i.item_id, i.quantity, i.unit
       from recipe_ingredient i
       -- Each recipe's ingredients once, even when it's planned more than once this week.
       where i.recipe_id in (select m.recipe_id from planned_meal m
                             where m.household_id = $1 and m.date between $2 and $3)
         and not i.skip`,
      [householdId, week, addDays(week, 6)],
    ),
    query<PlanStaple>(
      `select item_id, quantity, unit, active, paused_until::text as paused_until, every_n_weeks,
              start_week::text as start_week
       from staple where household_id = $1`,
      [householdId],
    ),
  ]);

  const byRecipe = new Map<string, typeof ingredients>();
  for (const ing of ingredients) byRecipe.set(ing.recipe_id, [...(byRecipe.get(ing.recipe_id) ?? []), ing]);
  const desired = buildDesiredLines(
    meals.map((m) => ({
      id: m.id,
      servings: m.servings,
      recipe: m.recipe ? { servings: m.recipe.servings, ingredients: byRecipe.get(m.recipe.id) ?? [] } : null,
    })),
    staples,
    week,
  );

  const wanted = desired.map((d) => d.item_id);
  const items = wanted.length
    ? await query<ItemInfo & { id: string }>(
        "select id, name, store_id, section_id from item where household_id = $1 and id = any($2::uuid[])",
        [householdId, wanted],
      )
    : [];
  return projectListLines(existing, carried, desired, new Map(items.map((i) => [i.id, i])));
}

export type DashboardItem = { name: string; quantity: string; section: string | null };

export type TonightMeal = {
  date: string;
  title: string;
  kind: "recipe" | "free_text";
  recipe_id: string | null;
  source_url: string | null;
  servings: number | null;
  app_path: string;
};

export type DashboardSnapshot = {
  today: string;
  /** The first thing planned tonight (kept for callers that show one dinner). */
  tonight: TonightMeal | null;
  /** Everything planned tonight, in the order it's listed on the day. Empty when nothing is planned. */
  tonight_meals: TonightMeal[];
  list: {
    week_start: string;
    items_left: number;
    unsorted: DashboardItem[];
    stores: { name: string; items_left: number; items: DashboardItem[] }[];
  };
};

type TonightRow = {
  date: string;
  recipe_id: string | null;
  free_text: string | null;
  servings: number | null;
  title: string | null;
  source_url: string | null;
  recipe_servings: number | null;
};

/** Tonight's planned rows as the API reports them, in order. Rows with nothing to show are left out. */
export function toTonightMeals(rows: TonightRow[]): TonightMeal[] {
  return rows
    .filter((t) => t.title || t.free_text)
    .map((t) => ({
      date: t.date,
      title: t.title ?? t.free_text ?? "",
      kind: t.recipe_id && t.title ? ("recipe" as const) : ("free_text" as const),
      recipe_id: t.title ? t.recipe_id : null,
      source_url: t.source_url,
      servings: t.servings ?? t.recipe_servings,
      app_path: t.recipe_id && t.title ? `/recipes/${t.recipe_id}` : `/week/${t.date}`,
    }));
}

/** Tonight's dinner and the items still to buy on the current list (not checked, not "have it"). */
export async function dashboardSnapshot(household: Household, now = new Date()): Promise<DashboardSnapshot> {
  const today = todayIn(household.time_zone, now);
  const week = listWeekFor(today);

  const [tonight, lines, layout] = await Promise.all([
    query<TonightRow>(
      `select m.date::text as date, m.recipe_id, m.free_text, m.servings,
              r.title, r.source_url, r.servings as recipe_servings
       from planned_meal m left join recipe r on r.id = m.recipe_id and r.household_id = m.household_id
       where m.household_id = $1 and m.date = $2
       order by m.position, m.id`,
      [household.id, today],
    ),
    loadProjectedList(household.id, week),
    loadLayout(household.id),
  ]);

  const left = lines.filter((l) => !l.checked && !l.have_it).map((l) => ({ ...l, item: { name: l.name } }));
  const sectionName = new Map(layout.sections.map((s) => [s.id, s.name]));
  const toItem = (l: (typeof left)[number]): DashboardItem => ({
    name: l.name,
    quantity: l.quantity_text,
    section: l.section_id ? (sectionName.get(l.section_id) ?? null) : null,
  });
  const grouped = groupByStore(left, layout);
  const tonightMeals = toTonightMeals(tonight);

  return {
    today,
    tonight: tonightMeals[0] ?? null,
    tonight_meals: tonightMeals,
    list: {
      week_start: week,
      items_left: left.length,
      unsorted: grouped.unsorted.map(toItem),
      stores: grouped.stores.map((s) => {
        const items = s.sections.flatMap((g) => g.lines.map(toItem));
        return { name: s.name, items_left: items.length, items };
      }),
    },
  };
}

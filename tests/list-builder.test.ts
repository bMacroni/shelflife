import { describe, expect, it } from "vitest";
import { buildDesiredLines, planListChanges, stapleDueThisWeek, type PlanStaple } from "@/lib/list-builder";

const week = "2026-12-13";

describe("buildDesiredLines", () => {
  it("combines the same item across recipes", () => {
    const lines = buildDesiredLines(
      [
        { id: "m1", servings: null, recipe: { servings: 4, ingredients: [{ item_id: "onion", quantity: 1, unit: "each" }] } },
        { id: "m2", servings: null, recipe: { servings: 4, ingredients: [{ item_id: "onion", quantity: 1, unit: "each" }] } },
        { id: "m3", servings: null, recipe: null },
      ],
      [],
      week,
    );
    expect(lines).toEqual([{ item_id: "onion", origin: "recipe", quantity_text: "2", sources: ["m1", "m2"] }]);
  });
  it("scales a recipe to the planned servings", () => {
    const lines = buildDesiredLines(
      [{ id: "m1", servings: 4, recipe: { servings: 8, ingredients: [{ item_id: "milk", quantity: 2, unit: "cup" }] } }],
      [],
      week,
    );
    expect(lines[0].quantity_text).toBe("1 cup");
  });
  it("adds staples even with no meals, and merges a staple with a recipe line", () => {
    const staple: PlanStaple = {
      item_id: "milk", quantity: 1, unit: "cup", active: true, paused_until: null, every_n_weeks: 1, start_week: week,
    };
    expect(buildDesiredLines([], [staple], week)).toEqual([
      { item_id: "milk", origin: "staple", quantity_text: "1 cup", sources: [] },
    ]);
    const merged = buildDesiredLines(
      [{ id: "m1", servings: null, recipe: { servings: 2, ingredients: [{ item_id: "milk", quantity: 8, unit: "fl oz" }] } }],
      [staple],
      week,
    );
    expect(merged).toEqual([{ item_id: "milk", origin: "recipe", quantity_text: "2 cups", sources: ["m1"] }]);
  });
});

describe("stapleDueThisWeek", () => {
  const base: PlanStaple = {
    item_id: "x", quantity: null, unit: null, active: true, paused_until: null, every_n_weeks: 1, start_week: week,
  };
  it("skips paused and inactive staples", () => {
    expect(stapleDueThisWeek({ ...base, active: false }, week)).toBe(false);
    expect(stapleDueThisWeek({ ...base, paused_until: "2026-12-20" }, week)).toBe(false);
    expect(stapleDueThisWeek({ ...base, paused_until: "2026-12-01" }, week)).toBe(true);
  });
  it("handles every other week", () => {
    expect(stapleDueThisWeek({ ...base, every_n_weeks: 2 }, week)).toBe(true);
    expect(stapleDueThisWeek({ ...base, every_n_weeks: 2 }, "2026-12-20")).toBe(false);
    expect(stapleDueThisWeek({ ...base, every_n_weeks: 2 }, "2026-12-27")).toBe(true);
  });
});

describe("planListChanges", () => {
  it("keeps rows matched by item, removes stale ones, and never removes one-offs", () => {
    const changes = planListChanges(
      [
        { id: "r1", item_id: "onion", origin: "recipe", quantity_text: "1", sources: ["m1"] },
        { id: "r2", item_id: "beef", origin: "recipe", quantity_text: "1 lb", sources: ["m2"] },
        { id: "r3", item_id: "candles", origin: "one_off", quantity_text: "", sources: [] },
      ],
      [
        { item_id: "onion", origin: "recipe", quantity_text: "2", sources: ["m1", "m3"] },
        { item_id: "milk", origin: "staple", quantity_text: "1 cup", sources: [] },
      ],
    );
    expect(changes.updates).toEqual([{ id: "r1", origin: "recipe", quantity_text: "2", sources: ["m1", "m3"] }]);
    expect(changes.deletes).toEqual(["r2"]);
    expect(changes.inserts.map((i) => i.item_id)).toEqual(["milk"]);
  });
});

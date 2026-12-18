import { describe, expect, it } from "vitest";
import { checkDashboardKey, projectListLines, toTonightMeals, type ProjectedLine } from "@/lib/dashboard";

const KEY = "a".repeat(20) + "b".repeat(20);

describe("checkDashboardKey", () => {
  it("stays off when no key is configured", () => {
    expect(checkDashboardKey(`Bearer ${KEY}`, undefined)).toBe("unset");
    expect(checkDashboardKey(`Bearer ${KEY}`, "  ")).toBe("unset");
  });
  it("stays off when the configured key is too short", () => {
    expect(checkDashboardKey("Bearer short", "short")).toBe("unset");
  });
  it("denies a missing, malformed or wrong key", () => {
    expect(checkDashboardKey(null, KEY)).toBe("denied");
    expect(checkDashboardKey(KEY, KEY)).toBe("denied");
    expect(checkDashboardKey(`Basic ${KEY}`, KEY)).toBe("denied");
    expect(checkDashboardKey(`Bearer ${KEY}x`, KEY)).toBe("denied");
  });
  it("accepts the right key", () => {
    expect(checkDashboardKey(`Bearer ${KEY}`, KEY)).toBe("ok");
    expect(checkDashboardKey(`bearer   ${KEY} `, `${KEY}\n`)).toBe("ok");
  });
});

const line = (over: Partial<ProjectedLine>): ProjectedLine => ({
  id: "l", item_id: "i", name: "Item", store_id: "aldi", section_id: "produce", quantity_text: "",
  origin: "recipe", checked: false, have_it: false, sources: [], ...over,
});

describe("projectListLines", () => {
  const items = new Map([
    ["eggs", { name: "Eggs", store_id: "aldi", section_id: "dairy" }],
    ["milk", { name: "Milk", store_id: "aldi", section_id: "dairy" }],
  ]);

  it("adds planned items not on the list yet, and drops lines the plan no longer needs", () => {
    const existing = [line({ id: "l1", item_id: "onion", name: "Onion", sources: ["m1"] })];
    const out = projectListLines(existing, [], [{ item_id: "eggs", origin: "staple", quantity_text: "1 dozen", sources: [] }], items);
    expect(out.map((l) => [l.name, l.quantity_text])).toEqual([["Eggs", "1 dozen"]]);
  });

  it("keeps check-offs and have-it marks, and updates amounts", () => {
    const existing = [
      line({ id: "l1", item_id: "milk", name: "Milk", origin: "staple", quantity_text: "1 gallon", checked: true }),
      line({ id: "l2", item_id: "eggs", name: "Eggs", origin: "staple", quantity_text: "1", have_it: true }),
    ];
    const out = projectListLines(
      existing,
      [],
      [
        { item_id: "milk", origin: "staple", quantity_text: "2 gallon", sources: [] },
        { item_id: "eggs", origin: "staple", quantity_text: "1", sources: [] },
      ],
      items,
    );
    expect(out.find((l) => l.item_id === "milk")).toMatchObject({ checked: true, quantity_text: "2 gallon" });
    expect(out.find((l) => l.item_id === "eggs")).toMatchObject({ have_it: true });
  });

  it("keeps one-offs and brings last week's open one-offs over once", () => {
    const existing = [line({ id: "l1", item_id: "foil", name: "Foil", origin: "one_off" })];
    const carried = [
      line({ id: "old1", item_id: "foil", name: "Foil", origin: "one_off" }),
      line({ id: "old2", item_id: "wipes", name: "Wipes", origin: "one_off", checked: true }),
    ];
    const out = projectListLines(existing, carried, [], items);
    expect(out.map((l) => l.name).sort()).toEqual(["Foil", "Wipes"]);
    expect(out.find((l) => l.item_id === "wipes")).toMatchObject({ checked: false, origin: "one_off" });
  });

  it("skips planned items it can't find", () => {
    const out = projectListLines([], [], [{ item_id: "ghost", origin: "recipe", quantity_text: "1", sources: ["m1"] }], items);
    expect(out).toEqual([]);
  });
});

describe("toTonightMeals", () => {
  const row = { date: "2026-12-18", source_url: null, recipe_servings: null, servings: null };
  it("reports every meal planned tonight, in order", () => {
    const meals = toTonightMeals([
      { ...row, recipe_id: "r1", title: "Tacos", free_text: null, source_url: "https://example.com/tacos", recipe_servings: 4 },
      { ...row, recipe_id: null, title: null, free_text: "Chips and salsa" },
    ]);
    expect(meals).toEqual([
      {
        date: "2026-12-18",
        title: "Tacos",
        kind: "recipe",
        recipe_id: "r1",
        source_url: "https://example.com/tacos",
        servings: 4,
        app_path: "/recipes/r1",
      },
      {
        date: "2026-12-18",
        title: "Chips and salsa",
        kind: "free_text",
        recipe_id: null,
        source_url: null,
        servings: null,
        app_path: "/week/2026-12-18",
      },
    ]);
  });
  it("is empty when nothing is planned", () => {
    expect(toTonightMeals([])).toEqual([]);
  });
});

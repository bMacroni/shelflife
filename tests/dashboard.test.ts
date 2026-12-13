import { describe, expect, it } from "vitest";
import { checkDashboardKey, projectListLines, type ProjectedLine } from "@/lib/dashboard";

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

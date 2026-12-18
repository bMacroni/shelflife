import { describe, expect, it } from "vitest";
import { autoScrollStep, indexAt, moveToGroup, reorder } from "@/lib/drag";

const rows = [
  { top: 0, bottom: 60 },
  { top: 68, bottom: 128 },
  { top: 136, bottom: 196 },
];

describe("dragging rows", () => {
  it("finds the row under the finger", () => {
    expect(indexAt(30, rows)).toBe(0);
    expect(indexAt(100, rows)).toBe(1);
    expect(indexAt(130, rows)).toBe(2); // in the gap, counts as the next row
    expect(indexAt(-40, rows)).toBe(0); // above the list
    expect(indexAt(900, rows)).toBe(2); // below the list
    expect(indexAt(10, [])).toBe(-1);
  });

  it("moves one entry and keeps the rest in order", () => {
    expect(reorder(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(reorder(["a", "b", "c", "d"], 3, 1)).toEqual(["a", "d", "b", "c"]);
    expect(reorder(["a", "b"], 1, 1)).toEqual(["a", "b"]);
    expect(reorder(["a", "b"], 0, 5)).toEqual(["a", "b"]);
  });

  it("finds a later row from boxes measured before the drag (the dragged row doesn't follow the finger)", () => {
    // Dragging row 0 down: the finger is over row 2's place, whatever row 0 looks like on screen now.
    expect(indexAt(150, rows)).toBe(2);
  });

  it("scrolls near the edges only", () => {
    expect(autoScrollStep(400, 800)).toBe(0);
    expect(autoScrollStep(5, 800)).toBeLessThan(0);
    expect(autoScrollStep(795, 800)).toBeGreaterThan(0);
    expect(autoScrollStep(0, 800)).toBe(-14);
    expect(autoScrollStep(800, 800)).toBe(14);
  });
});

describe("moving one meal between days that hold several", () => {
  const days = [
    { date: "sun", meals: [{ id: "a" }, { id: "b" }] },
    { date: "mon", meals: [] as { id: string }[] },
    { date: "tue", meals: [{ id: "c" }] },
  ];

  it("moves only the dragged meal and leaves the rest of its day", () => {
    const next = moveToGroup(days, 0, 1, "b");
    expect(next[0].meals.map((m) => m.id)).toEqual(["a"]);
    expect(next[1].meals.map((m) => m.id)).toEqual(["b"]);
    expect(next[2]).toBe(days[2]);
  });

  it("adds to the end of a planned day instead of swapping", () => {
    const next = moveToGroup(days, 0, 2, "a");
    expect(next[0].meals.map((m) => m.id)).toEqual(["b"]);
    expect(next[2].meals.map((m) => m.id)).toEqual(["c", "a"]);
  });

  it("changes nothing for the same day or an unknown meal", () => {
    expect(moveToGroup(days, 0, 0, "a")).toBe(days);
    expect(moveToGroup(days, 0, 1, "zzz")).toBe(days);
  });
});

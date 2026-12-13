import { describe, expect, it } from "vitest";
import { indexAt, reorder } from "@/lib/drag";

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
});

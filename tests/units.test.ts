import { describe, expect, it } from "vitest";
import { combineAmounts, formatAmounts, formatNumber } from "@/lib/units";

describe("combineAmounts", () => {
  it("adds the same unit", () => {
    expect(formatAmounts(combineAmounts([{ quantity: 1, unit: "each" }, { quantity: 2, unit: "each" }]))).toBe("3");
  });
  it("converts volume to the largest unit used", () => {
    expect(formatAmounts(combineAmounts([{ quantity: 1, unit: "cup" }, { quantity: 8, unit: "fl oz" }]))).toBe("2 cups");
  });
  it("keeps units that don't convert side by side", () => {
    expect(formatAmounts(combineAmounts([{ quantity: 2, unit: "clove" }, { quantity: 1, unit: "tbsp" }]))).toBe(
      "2 cloves, 1 tbsp",
    );
  });
  it("drops 'to taste' amounts", () => {
    expect(combineAmounts([{ quantity: null, unit: null }, { quantity: null, unit: null }])).toEqual([]);
    expect(formatAmounts(combineAmounts([{ quantity: null, unit: null }, { quantity: 1, unit: "tsp" }]))).toBe("1 tsp");
  });
  it("converts weight", () => {
    expect(formatAmounts(combineAmounts([{ quantity: 1, unit: "lb" }, { quantity: 8, unit: "oz" }]))).toBe("1½ lb");
  });
});

describe("formatNumber", () => {
  it("shows common fractions", () => {
    expect(formatNumber(0.5)).toBe("½");
    expect(formatNumber(1.25)).toBe("1¼");
    expect(formatNumber(2)).toBe("2");
    expect(formatNumber(0.333)).toBe("⅓");
  });
});

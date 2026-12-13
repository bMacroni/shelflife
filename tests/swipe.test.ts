import { describe, expect, it } from "vitest";
import { isSideways, swipeDone, swipeThreshold } from "@/lib/swipe";

describe("swiping a list row", () => {
  it("needs about a third of the row, between 60 and 120 pixels", () => {
    expect(swipeThreshold(360)).toBe(120);
    expect(swipeThreshold(300)).toBe(105);
    expect(swipeThreshold(100)).toBe(60);
  });
  it("counts only a long enough swipe to the left", () => {
    expect(swipeDone(-130, 360)).toBe(true);
    expect(swipeDone(-80, 360)).toBe(false);
    expect(swipeDone(130, 360)).toBe(false);
  });
  it("tells a sideways swipe from a scroll or a tap", () => {
    expect(isSideways(-30, 5)).toBe(true);
    expect(isSideways(-30, 25)).toBe(false); // mostly down: a scroll
    expect(isSideways(-6, 0)).toBe(false); // too small: a tap
  });
});

import { describe, expect, it } from "vitest";
import { listWeekFor, todayIn, weekDates, weekStart } from "@/lib/week";

describe("weeks", () => {
  it("starts on Sunday", () => {
    expect(weekStart("2026-12-16")).toBe("2026-12-13"); // Wednesday -> Sunday
    expect(weekStart("2026-12-13")).toBe("2026-12-13");
    expect(weekDates("2026-12-13")).toEqual([
      "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19",
    ]);
  });
  it("shows next week's list from Saturday", () => {
    expect(listWeekFor("2026-12-19")).toBe("2026-12-20"); // Saturday
    expect(listWeekFor("2026-12-20")).toBe("2026-12-20"); // Sunday
    expect(listWeekFor("2026-12-18")).toBe("2026-12-13"); // Friday
  });
  it("uses Chicago time for today", () => {
    // 2026-12-13 03:00 UTC is still Dec 12 in Chicago.
    expect(todayIn("America/Chicago", new Date("2026-12-13T03:00:00Z"))).toBe("2026-12-12");
  });
});

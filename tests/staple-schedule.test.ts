import { describe, expect, it } from "vitest";
import type { PlanStaple } from "@/lib/list-builder";
import { currentFrequency, describeSchedule, frequencySettings, nextDueWeek, parseFrequency } from "@/lib/staple-schedule";

const week = "2026-12-13";
const base: PlanStaple = {
  item_id: "x", quantity: null, unit: null, active: true, paused_until: null, every_n_weeks: 1, start_week: week,
};

describe("frequencySettings", () => {
  it("starts every other week on this list or the next one", () => {
    expect(frequencySettings("biweekly-this", week, "2026-11-01")).toEqual({ every_n_weeks: 2, start_week: week });
    expect(frequencySettings("biweekly-next", week, "2026-11-01")).toEqual({ every_n_weeks: 2, start_week: "2026-12-20" });
    expect(frequencySettings("weekly", week, "2026-11-01")).toEqual({ every_n_weeks: 1, start_week: "2026-11-01" });
  });
  it("treats anything unknown as every week", () => {
    expect(parseFrequency("nonsense")).toBe("weekly");
    expect(parseFrequency("biweekly-next")).toBe("biweekly-next");
  });
});

describe("schedule words", () => {
  it("says when an every-other-week staple comes next", () => {
    const s = { ...base, every_n_weeks: 2 };
    expect(describeSchedule(s, week)).toBe("Every other week, on this week's list");
    expect(describeSchedule(s, "2026-12-20")).toBe("Every other week, next on the Dec 27 list");
    expect(describeSchedule(base, week)).toBe("Every week");
  });
  it("keeps the rhythm from the week it started", () => {
    const s = { ...base, every_n_weeks: 2, start_week: "2026-12-20" };
    expect(nextDueWeek(s, week)).toBe("2026-12-20");
    expect(currentFrequency(s, week)).toBe("biweekly-next");
    expect(currentFrequency(s, "2026-12-20")).toBe("biweekly-this");
    expect(currentFrequency(base, week)).toBe("weekly");
  });
});

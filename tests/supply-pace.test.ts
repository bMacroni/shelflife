import { describe, expect, it } from "vitest";
import { describeDue, describePace, shouldSuggest, supplyPace, weeksBetween } from "@/lib/supply-pace";

const w = (n: number) => {
  const d = new Date(Date.UTC(2026, 10, 1) + n * 7 * 86400000); // Sunday Nov 1, 2026
  return d.toISOString().slice(0, 10);
};

describe("weeksBetween", () => {
  it("counts whole weeks between Sundays", () => {
    expect(weeksBetween(w(0), w(3))).toBe(3);
    expect(weeksBetween(w(2), w(2))).toBe(0);
  });
});

describe("supplyPace", () => {
  it("knows nothing before the first buy", () => {
    const p = supplyPace([], w(5));
    expect(p).toMatchObject({ timesBought: 0, lastBought: null, lastsWeeks: null, due: false });
    expect(describePace(p)).toMatch(/Not bought/);
  });

  it("waits for a second buy before guessing", () => {
    const p = supplyPace([w(1)], w(5));
    expect(p).toMatchObject({ timesBought: 1, lastBought: w(1), lastsWeeks: null, weeksSince: 4, due: false });
    expect(describePace(p)).toBe("Last bought 4 weeks ago. Shelf Life learns how long it lasts after the next buy.");
  });

  it("learns the pace and says when it's due", () => {
    const bought = [w(0), w(3), w(6)];
    expect(supplyPace(bought, w(8))).toMatchObject({ lastsWeeks: 3, weeksSince: 2, dueWeek: w(9), due: false });
    expect(supplyPace(bought, w(9))).toMatchObject({ due: true });
    expect(supplyPace(bought, w(11))).toMatchObject({ due: true, weeksSince: 5 });
  });

  it("isn't thrown off by one bulk buy", () => {
    // Every 2 weeks, then one 8-week gap after a big sale.
    const p = supplyPace([w(0), w(2), w(4), w(12), w(14)], w(15));
    expect(p.lastsWeeks).toBe(2);
    expect(p.due).toBe(false);
    expect(supplyPace([w(0), w(2), w(4), w(12), w(14)], w(16)).due).toBe(true);
  });

  it("follows the recent pace as habits change", () => {
    // Every week for a long while, then every 3 weeks lately.
    const bought = [0, 1, 2, 3, 4, 5, 6, 7, 10, 13, 16, 19, 22, 25].map(w);
    expect(supplyPace(bought, w(26)).lastsWeeks).toBe(3);
  });

  it("ignores duplicate weeks and weeks after the one shown", () => {
    const p = supplyPace([w(0), w(0), w(2), w(9)], w(3));
    expect(p).toMatchObject({ timesBought: 2, lastBought: w(2), lastsWeeks: 2, weeksSince: 1 });
  });

  it("reads plainly", () => {
    const p = supplyPace([w(0), w(1)], w(1));
    expect(describePace(p)).toBe("Bought this week. Usually lasts about 1 week.");
    expect(describeDue(supplyPace([w(0), w(3), w(6)], w(9)))).toBe("Usually lasts about 3 weeks, last bought 3 weeks ago");
  });
});

describe("shouldSuggest", () => {
  const due = supplyPace([w(0), w(2)], w(4));
  const notDue = supplyPace([w(0), w(2)], w(3));

  it("suggests a due supply that isn't on the list", () => {
    expect(shouldSuggest(due, false, null, w(4))).toBe(true);
    expect(shouldSuggest(notDue, false, null, w(3))).toBe(false);
  });

  it("stays quiet when it's already on this week's list", () => {
    expect(shouldSuggest(due, true, null, w(4))).toBe(false);
  });

  it("respects Not yet until the next week", () => {
    expect(shouldSuggest(due, false, w(5), w(4))).toBe(false);
    expect(shouldSuggest(due, false, w(5), w(5))).toBe(true);
  });
});

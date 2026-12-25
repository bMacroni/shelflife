import { describe, expect, it } from "vitest";
import { estimateTotal, expectedPrice, formatCents, moneyInput, parseMoney, toPriceBook } from "@/lib/prices";

const book = toPriceBook([
  { item_id: "milk", store_id: "aldi", cents: 289, date: "2026-12-19" },
  { item_id: "milk", store_id: "tj", cents: 349, date: "2026-12-12" },
  { item_id: "eggs", store_id: "tj", cents: 399, date: "2026-12-12" },
]);

describe("expectedPrice", () => {
  it("uses the store's own price", () => {
    expect(expectedPrice(book, "milk", "tj")).toBe(349);
  });
  it("uses the lowest known price for either-store items or a store with no price", () => {
    expect(expectedPrice(book, "milk", null)).toBe(289);
    expect(expectedPrice(book, "eggs", "aldi")).toBe(399);
  });
  it("is null for items never bought", () => {
    expect(expectedPrice(book, "kale", "aldi")).toBeNull();
  });
});

describe("estimateTotal", () => {
  it("adds known prices and counts the rest", () => {
    const items = [
      { item_id: "milk", store_id: "aldi" },
      { item_id: "eggs", store_id: null },
      { item_id: "kale", store_id: "aldi" },
    ];
    expect(estimateTotal(book, items)).toEqual({ cents: 688, priced: 2, unpriced: 1 });
    expect(estimateTotal(book, items, "tj")).toEqual({ cents: 748, priced: 2, unpriced: 1 });
  });
});

describe("money", () => {
  it("formats cents", () => {
    expect(formatCents(249)).toBe("$2.49");
    expect(formatCents(-50)).toBe("-$0.50");
    expect(formatCents(3456, { round: true })).toBe("$35");
    expect(formatCents(456, { round: true })).toBe("$4.56");
  });
  it("reads typed prices", () => {
    expect(parseMoney("2.49")).toBe(249);
    expect(parseMoney("$12")).toBe(1200);
    expect(parseMoney(" 1,234.5 ")).toBe(123450);
    expect(parseMoney(".99")).toBe(99);
    expect(parseMoney("-0.50")).toBe(-50);
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("two")).toBeNull();
    expect(parseMoney("1.999")).toBeNull();
  });
  it("fills price boxes", () => {
    expect(moneyInput(249)).toBe("2.49");
    expect(moneyInput(null)).toBe("");
  });
});

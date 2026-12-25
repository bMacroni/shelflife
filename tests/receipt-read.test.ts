import { describe, expect, it } from "vitest";
import { cleanReadReceipt, linesTotal, matchStore } from "@/lib/receipt-read";

const stores = [
  { id: "a", name: "Aldi", is_either: false },
  { id: "t", name: "Trader Joe's", is_either: false },
  { id: "e", name: "Either", is_either: true },
];

describe("cleanReadReceipt", () => {
  it("keeps good lines, turns dollars into cents and matches item names", () => {
    const read = cleanReadReceipt(
      {
        store: "ALDI",
        date: "2026-12-19",
        lines: [
          { text: "GRND BEEF 80/20", price: 5.49, count: 1, item: "ground beef" },
          { text: "BANANAS 2 @ 0.25", price: "0.50", count: 2, item: "Bananas" },
          { text: "BAG", price: 0.1, count: 1, item: null },
          { text: "", price: 1, item: "x" },
          { text: "FREEBIE", price: 0, item: "x" },
          { text: "WEIRD", price: "abc", item: "x" },
          "nonsense",
        ],
        tax: 0.62,
        total: 6.71,
      },
      ["Ground beef", "Milk"],
    );
    expect(read).toEqual({
      store: "ALDI",
      date: "2026-12-19",
      lines: [
        { text: "GRND BEEF 80/20", price_cents: 549, count: 1, item: "Ground beef" },
        { text: "BANANAS 2 @ 0.25", price_cents: 50, count: 2, item: "Bananas" },
        { text: "BAG", price_cents: 10, count: 1, item: null },
      ],
      tax_cents: 62,
      total_cents: 671,
    });
  });

  it("drops bad dates and odd counts", () => {
    const read = cleanReadReceipt({ date: "12/19/26", lines: [{ text: "MILK", price: 2.89, count: 2.5, item: "Milk" }] }, []);
    expect(read?.date).toBeNull();
    expect(read?.lines[0].count).toBe(1);
    expect(read?.total_cents).toBeNull();
  });

  it("is null when nothing could be read", () => {
    expect(cleanReadReceipt(null, [])).toBeNull();
    expect(cleanReadReceipt({ lines: [] }, [])).toBeNull();
    expect(cleanReadReceipt("text", [])).toBeNull();
  });
});

describe("matchStore", () => {
  it("finds the store by the printed name", () => {
    expect(matchStore("ALDI #123", stores)).toBe("a");
    expect(matchStore("TRADER JOE'S", stores)).toBe("t");
    expect(matchStore("Trader Joes", stores)).toBe("t");
  });
  it("never picks Either and gives up on unknown stores", () => {
    expect(matchStore("Either", stores)).toBeNull();
    expect(matchStore("Costco", stores)).toBeNull();
    expect(matchStore(null, stores)).toBeNull();
  });
});

it("adds up lines", () => {
  expect(linesTotal([{ price_cents: 549 }, { price_cents: -50 }])).toBe(499);
});

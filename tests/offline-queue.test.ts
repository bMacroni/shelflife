import { describe, expect, it } from "vitest";
import { applyPending, enqueue, parseQueue, settle } from "@/lib/offline-queue";

describe("check-offs waiting for a signal", () => {
  it("keeps only the latest change per item", () => {
    let q = enqueue([], { lineId: "a", checked: true });
    q = enqueue(q, { lineId: "b", checked: true });
    q = enqueue(q, { lineId: "a", checked: false });
    expect(q).toEqual([
      { lineId: "b", checked: true },
      { lineId: "a", checked: false },
    ]);
  });

  it("drops what the server saved, but not an item changed again since", () => {
    const sent = [
      { lineId: "a", checked: true },
      { lineId: "b", checked: true },
    ];
    const now = enqueue(sent, { lineId: "b", checked: false });
    expect(settle(now, sent)).toEqual([{ lineId: "b", checked: false }]);
  });

  it("shows waiting check-offs over the server's lines", () => {
    const lines = [
      { id: "a", checked: false },
      { id: "b", checked: true },
      { id: "c", checked: false },
    ];
    expect(applyPending(lines, [{ lineId: "a", checked: true }, { lineId: "b", checked: false }])).toEqual([
      { id: "a", checked: true },
      { id: "b", checked: false },
      { id: "c", checked: false },
    ]);
    expect(applyPending(lines, [])).toBe(lines);
  });

  it("ignores a damaged saved queue", () => {
    expect(parseQueue(null)).toEqual([]);
    expect(parseQueue("not json")).toEqual([]);
    expect(parseQueue('{"a":1}')).toEqual([]);
    expect(parseQueue('[{"lineId":"a","checked":true},{"lineId":3},null]')).toEqual([{ lineId: "a", checked: true }]);
  });
});

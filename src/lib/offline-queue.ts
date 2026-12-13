// Check-offs made in the store wait on the phone until there's a signal, then go to the server.
// Only the latest change per item matters: checking and unchecking an item offline sends nothing.

export type PendingCheck = { lineId: string; checked: boolean };
export type Queue = PendingCheck[];

/** Add a change. A second change to the same item replaces the first. */
export function enqueue(queue: Queue, change: PendingCheck): Queue {
  return [...queue.filter((c) => c.lineId !== change.lineId), change];
}

/** Drop the changes the server confirmed, unless the item was changed again since they were sent. */
export function settle(queue: Queue, sent: Queue): Queue {
  return queue.filter((c) => !sent.some((s) => s.lineId === c.lineId && s.checked === c.checked));
}

/** Show waiting changes on top of what the server last said. */
export function applyPending<L extends { id: string; checked: boolean }>(lines: L[], queue: Queue): L[] {
  if (queue.length === 0) return lines;
  const pending = new Map(queue.map((c) => [c.lineId, c.checked]));
  return lines.map((l) => (pending.has(l.id) && pending.get(l.id) !== l.checked ? { ...l, checked: pending.get(l.id)! } : l));
}

/** Read a saved queue, ignoring anything that isn't one. */
export function parseQueue(raw: string | null): Queue {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter(
      (c): c is PendingCheck =>
        typeof c === "object" && c !== null && typeof c.lineId === "string" && typeof c.checked === "boolean",
    );
  } catch {
    return [];
  }
}

export const queueKey = (listId: string) => `shelflife:checks:${listId}`;
export const linesKey = (listId: string) => `shelflife:lines:${listId}`;

// Pure helpers for dragging rows in a vertical list (meals between days, sections in walking order).

export type RowBox = { top: number; bottom: number };

/** The row under the finger. Above the first row counts as the first; below the last counts as the last. */
export function indexAt(y: number, rows: RowBox[]): number {
  if (rows.length === 0) return -1;
  for (let i = 0; i < rows.length; i++) {
    if (y < rows[i].bottom) return i;
  }
  return rows.length - 1;
}

/** A copy of the list with one entry moved from one place to another. */
export function reorder<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/**
 * How far to scroll the page this frame while a finger drags near an edge: up near the top, down near the bottom
 * (where the tab dock sits), faster the closer it gets. 0 in the middle of the screen.
 */
export function autoScrollStep(clientY: number, viewportHeight: number, edge = 110, maxStep = 14): number {
  if (clientY < edge) return -Math.ceil(maxStep * Math.min(1, (edge - clientY) / edge));
  const fromBottom = viewportHeight - clientY;
  if (fromBottom < edge) return Math.ceil(maxStep * Math.min(1, (edge - fromBottom) / edge));
  return 0;
}

/**
 * Move one entry (by id) from one group to the end of another, leaving every other entry where it is.
 * Used for meals between days, where a day holds several. Returns the same array when nothing moves.
 */
export function moveToGroup<E extends { id: string }, G extends { meals: E[] }>(groups: G[], from: number, to: number, id: string): G[] {
  const entry = groups[from]?.meals.find((m) => m.id === id);
  if (!entry || from === to || !groups[to]) return groups;
  return groups.map((g, i) =>
    i === from ? { ...g, meals: g.meals.filter((m) => m.id !== id) } : i === to ? { ...g, meals: [...g.meals, entry] } : g,
  );
}

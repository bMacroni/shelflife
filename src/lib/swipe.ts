// When a sideways swipe on a list row counts.

/** How far left a row has to travel (in pixels) before letting go marks it. */
export function swipeThreshold(rowWidth: number): number {
  return Math.min(120, Math.max(60, rowWidth * 0.35));
}

/** True when the finger let go far enough to the left. */
export function swipeDone(dx: number, rowWidth: number): boolean {
  return dx <= -swipeThreshold(rowWidth);
}

/** A move counts as a sideways swipe (and not a scroll or a tap) once it goes clearly more across than down. */
export function isSideways(dx: number, dy: number): boolean {
  return Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5;
}

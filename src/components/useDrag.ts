"use client";

import { useEffect, useRef, useState } from "react";
import { autoScrollStep, indexAt, type RowBox } from "@/lib/drag";

/** `key` names what's being dragged when a row holds more than one draggable thing (meals on a day). */
export type DragState = { from: number; over: number; offset: number; key?: string };

/**
 * Drag a row by its handle to another row. Works with a finger on Android (pointer events) and a mouse.
 * The handle needs touch-action: none so the page doesn't scroll instead.
 *
 * The rows' places are measured once, when the drag starts, in page coordinates. Measuring them during the drag
 * would also measure the dragged row, which moves with the finger and always sits under it, so a drop on any
 * row below it was never found. Near the top or bottom edge of the screen the page scrolls so every row can be
 * reached.
 */
export function useDrag(onDrop: (from: number, to: number, key?: string) => void) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const rows = useRef<(HTMLElement | null)[]>([]);
  const session = useRef<{ index: number; key?: string; startY: number; boxes: RowBox[]; y: number; over: number } | null>(null);
  const frame = useRef<number | null>(null);

  function update() {
    const s = session.current;
    if (!s) return;
    const pageY = s.y + window.scrollY;
    s.over = indexAt(pageY, s.boxes);
    setDrag({ from: s.index, over: s.over, offset: pageY - s.startY, key: s.key });
  }

  function stopScrolling() {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }

  // While the finger rests near an edge, keep scrolling and keep the target up to date.
  function scrollLoop() {
    const s = session.current;
    if (!s) return stopScrolling();
    const step = autoScrollStep(s.y, window.innerHeight);
    if (step !== 0) {
      const before = window.scrollY;
      window.scrollBy(0, step);
      if (window.scrollY !== before) update();
    }
    frame.current = requestAnimationFrame(scrollLoop);
  }

  function end(drop: boolean) {
    const s = session.current;
    session.current = null;
    stopScrolling();
    setDrag(null);
    if (drop && s && s.over >= 0 && s.over !== s.index) onDrop(s.index, s.over, s.key);
  }

  useEffect(() => stopScrolling, []);

  /** Props for a drag handle in row `index`. Pass `key` when the row has several handles, to say which thing moves. */
  function handleProps(index: number, key?: string) {
    return {
      style: { touchAction: "none" } as React.CSSProperties,
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        const boxes = rows.current.map((el) => {
          const r = el?.getBoundingClientRect();
          return { top: (r?.top ?? 0) + window.scrollY, bottom: (r?.bottom ?? 0) + window.scrollY };
        });
        session.current = { index, key, startY: e.clientY + window.scrollY, boxes, y: e.clientY, over: index };
        setDrag({ from: index, over: index, offset: 0, key });
        stopScrolling();
        frame.current = requestAnimationFrame(scrollLoop);
      },
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        if (!session.current) return;
        session.current.y = e.clientY;
        update();
      },
      onPointerUp: () => end(true),
      onPointerCancel: () => end(false),
      onClick: (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
      },
    };
  }

  function rowRef(index: number) {
    return (el: HTMLElement | null) => {
      rows.current[index] = el;
    };
  }

  return { drag, handleProps, rowRef };
}

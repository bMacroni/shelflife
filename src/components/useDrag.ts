"use client";

import { useRef, useState } from "react";
import { indexAt } from "@/lib/drag";

export type DragState = { from: number; over: number; offset: number };

/**
 * Drag a row by its handle to another row. Works with a finger on Android (pointer events) and a mouse.
 * The handle needs touch-action: none so the page doesn't scroll instead.
 */
export function useDrag(onDrop: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const rows = useRef<(HTMLElement | null)[]>([]);
  const start = useRef<{ index: number; y: number } | null>(null);
  const over = useRef(-1);

  function boxes() {
    return rows.current.map((el) => {
      const r = el?.getBoundingClientRect();
      return { top: r?.top ?? 0, bottom: r?.bottom ?? 0 };
    });
  }

  function handleProps(index: number) {
    return {
      style: { touchAction: "none" } as React.CSSProperties,
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { index, y: e.clientY };
        over.current = index;
        setDrag({ from: index, over: index, offset: 0 });
      },
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        if (!start.current) return;
        over.current = indexAt(e.clientY, boxes());
        setDrag({ from: start.current.index, over: over.current, offset: e.clientY - start.current.y });
      },
      onPointerUp: () => {
        const s = start.current;
        start.current = null;
        setDrag(null);
        if (s && over.current >= 0 && over.current !== s.index) onDrop(s.index, over.current);
      },
      onPointerCancel: () => {
        start.current = null;
        setDrag(null);
      },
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

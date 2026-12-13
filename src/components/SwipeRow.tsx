"use client";

import { useRef, useState } from "react";
import { isSideways, swipeDone, swipeThreshold } from "@/lib/swipe";

/**
 * Swipe a row to the left to run one action, like marking an item "Have it".
 * Up-and-down still scrolls the page, and a plain tap still reaches the row.
 */
export function SwipeRow({ label, onSwipe, children }: { label: string; onSwipe: () => void; children: React.ReactNode }) {
  const [dx, setDx] = useState(0);
  const [moving, setMoving] = useState(false);
  const start = useRef<{ x: number; y: number; sideways: boolean } | null>(null);
  const width = useRef(320);
  const justSwiped = useRef(false);

  function end(commit: boolean) {
    if (start.current?.sideways) {
      justSwiped.current = true; // the lift at the end isn't a tap
      if (commit && swipeDone(dx, width.current)) onSwipe();
    }
    start.current = null;
    setMoving(false);
    setDx(0);
  }

  const ready = dx <= -swipeThreshold(width.current);

  return (
    <div className="relative overflow-hidden">
      <div
        className={`absolute inset-0 flex items-center justify-end px-5 text-sm font-bold ${
          ready ? "bg-brand text-night" : "bg-stone-300 text-ink"
        }`}
        aria-hidden
      >
        {label}
      </div>
      <div
        className="relative bg-surface"
        style={{ transform: `translateX(${dx}px)`, transition: moving ? "none" : "transform 150ms", touchAction: "pan-y" }}
        onPointerDown={(e) => {
          justSwiped.current = false;
          width.current = e.currentTarget.getBoundingClientRect().width || 320;
          start.current = { x: e.clientX, y: e.clientY, sideways: false };
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s) return;
          const mx = e.clientX - s.x;
          if (!s.sideways) {
            if (!isSideways(mx, e.clientY - s.y)) return;
            s.sideways = true;
            setMoving(true);
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          setDx(Math.min(0, mx));
        }}
        onPointerUp={() => end(true)}
        onPointerCancel={() => end(false)}
        onClickCapture={(e) => {
          if (justSwiped.current) {
            e.preventDefault();
            e.stopPropagation();
            justSwiped.current = false;
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}

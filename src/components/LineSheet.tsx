"use client";

import { useRef, useState, useTransition } from "react";
import type { LayoutData } from "@/lib/grouping";
import { correctPlacement } from "@/app/list/actions";

/** Bottom sheet to fix an item's store and section. The choice is remembered for future lists. */
export function LineSheet({
  line,
  layout,
  onClose,
  onSave,
}: {
  line: { id: string; store_id: string | null; section_id: string | null; item: { name: string } };
  layout: LayoutData;
  onClose: () => void;
  /** Where to save the choice. Defaults to fixing a line on this week's list. */
  onSave?: (storeId: string, sectionId: string) => Promise<void>;
}) {
  const [storeId, setStoreId] = useState(line.store_id ?? layout.stores[0]?.id ?? "");
  const [sectionId, setSectionId] = useState(line.section_id ?? layout.sections[0]?.id ?? "");
  const [pending, start] = useTransition();

  return (
    <div className="fixed inset-0 z-30 flex items-end bg-black/70" onClick={onClose}>
      <div
        className="w-full rounded-t-[2rem] bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-1 font-display text-lg font-extrabold">Where do you buy {line.item.name}?</h2>
        <p className="mb-4 text-sm text-stone-500">Shelf Life will remember this for every future list.</p>
        <div className="mb-3 flex flex-wrap gap-2">
          {layout.stores.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStoreId(s.id)}
              className={storeId === s.id ? "btn-primary" : "btn-secondary"}
            >
              {s.name}
            </button>
          ))}
        </div>
        <div className="mb-5 grid grid-cols-2 gap-2">
          {layout.sections.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSectionId(s.id)}
              className={`${sectionId === s.id ? "btn-primary" : "btn-secondary"} text-sm`}
            >
              {s.name}
            </button>
          ))}
        </div>
        <button
          className="btn-primary w-full"
          disabled={pending || !storeId || !sectionId}
          onClick={() =>
            start(async () => {
              await (onSave ? onSave(storeId, sectionId) : correctPlacement(line.id, storeId, sectionId));
              onClose();
            })
          }
        >
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

/** Long-press (about half a second) to open the sheet. A normal tap still works for the row's own action. */
export function useLongPress(onLongPress: () => void, ms = 500) {
  // Refs, not plain variables: the long press usually opens a sheet, which re-renders the row
  // before the finger lifts, and the click that follows must still know it was a long press.
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fired = useRef(false);
  const from = useRef({ x: 0, y: 0 });
  const callback = useRef(onLongPress);
  callback.current = onLongPress;
  return {
    onPointerDown: (e: React.PointerEvent) => {
      fired.current = false;
      from.current = { x: e.clientX, y: e.clientY };
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        fired.current = true;
        callback.current();
      }, ms);
    },
    // A finger that moves (a swipe or a scroll) isn't a press and hold.
    onPointerMove: (e: React.PointerEvent) => {
      if (Math.abs(e.clientX - from.current.x) > 10 || Math.abs(e.clientY - from.current.y) > 10) clearTimeout(timer.current);
    },
    onPointerUp: () => clearTimeout(timer.current),
    onPointerLeave: () => clearTimeout(timer.current),
    onPointerCancel: () => clearTimeout(timer.current),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    wasLongPress: () => fired.current,
  };
}

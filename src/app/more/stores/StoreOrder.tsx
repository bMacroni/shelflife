"use client";

import { useState, useTransition } from "react";
import { Icon } from "@/components/Icon";
import { useDrag } from "@/components/useDrag";
import { reorder } from "@/lib/drag";
import { saveOrder } from "./actions";

type StoreSections = { id: string; name: string; sections: { id: string; name: string }[] };

/** One store's sections, first aisle to last. Drag the handle or use the arrows; each change saves right away. */
export function StoreOrder({ stores: initial, initialStoreId }: { stores: StoreSections[]; initialStoreId?: string }) {
  const [stores, setStores] = useState(initial);
  const [storeId, setStoreId] = useState(initialStoreId ?? initial[0]?.id);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const store = stores.find((s) => s.id === storeId);

  function move(from: number, to: number) {
    if (!store) return;
    const before = store.sections;
    const after = reorder(before, from, to);
    setError(null);
    setStores((ss) => ss.map((s) => (s.id === store.id ? { ...s, sections: after } : s)));
    start(async () => {
      try {
        await saveOrder(store.id, after.map((x) => x.id));
      } catch {
        setStores((ss) => ss.map((s) => (s.id === store.id ? { ...s, sections: before } : s)));
        setError("That change didn't save. Check your connection and try again.");
      }
    });
  }

  const { drag, handleProps, rowRef } = useDrag(move);
  if (!store) return <p className="text-stone-500">No stores yet.</p>;

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-2">
        {stores.map((s) => (
          <button key={s.id} onClick={() => setStoreId(s.id)} className={s.id === storeId ? "btn-primary" : "btn-secondary"}>
            {s.name}
          </button>
        ))}
      </div>
      {error && <p className="mb-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <ol className="space-y-2">
        {store.sections.map((section, i) => {
          const dragging = drag?.from === i;
          const target = drag && drag.over === i && drag.from !== i;
          return (
            <li
              key={section.id}
              ref={rowRef(i)}
              className={`card relative flex min-h-14 items-center ${dragging ? "z-10 shadow-lg" : ""} ${
                target ? "border-brand bg-brand-light" : ""
              }`}
              style={dragging ? { transform: `translateY(${drag.offset}px)` } : undefined}
            >
              <button
                type="button"
                {...handleProps(i)}
                className="flex min-h-14 w-12 shrink-0 cursor-grab items-center justify-center text-xl text-stone-400"
                aria-label={`Drag ${section.name}`}
              >
                <Icon name="grip" />
              </button>
              <span className="w-6 text-sm text-stone-400">{i + 1}</span>
              <span className="flex-1 font-medium">{section.name}</span>
              <button
                type="button"
                className="min-h-14 w-11 text-lg text-stone-500 disabled:opacity-25"
                disabled={i === 0}
                onClick={() => move(i, i - 1)}
                aria-label={`Move ${section.name} up`}
              >
                <Icon name="arrowUp" className="mx-auto" />
              </button>
              <button
                type="button"
                className="min-h-14 w-11 text-lg text-stone-500 disabled:opacity-25"
                disabled={i === store.sections.length - 1}
                onClick={() => move(i, i + 1)}
                aria-label={`Move ${section.name} down`}
              >
                <Icon name="arrowDown" className="mx-auto" />
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-center text-xs text-stone-400">{saving ? "Saving…" : "Changes save right away."}</p>
    </>
  );
}

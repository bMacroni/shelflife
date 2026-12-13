"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LineSheet } from "@/components/LineSheet";
import type { LayoutData } from "@/lib/grouping";
import type { IngredientPlacement } from "@/lib/recipes";
import { placeIngredient } from "../../actions";

/** Where each ingredient is bought. Changing one here changes it on every future list (UC-03, UC-07). */
export function IngredientPlaces({
  recipeId,
  places,
  layout,
}: {
  recipeId: string;
  places: IngredientPlacement[];
  layout: LayoutData;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<IngredientPlacement | null>(null);
  const storeName = (id: string | null) => layout.stores.find((s) => s.id === id)?.name;
  const sectionName = (id: string | null) => layout.sections.find((s) => s.id === id)?.name;

  return (
    <section className="mt-8">
      <h2 className="mb-1 text-lg font-semibold">Where to buy</h2>
      <p className="mb-2 text-sm text-stone-500">
        Tap an ingredient to change its store or aisle. Shelf Life remembers it for every list. Changes to the lines above
        show here after you save.
      </p>
      <ul className="card divide-y divide-stone-100">
        {places
          .filter((p) => p.item_id)
          .map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => setOpen(p)} className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left">
                <span className="flex-1">{p.item_name}</span>
                <span className="text-right text-sm text-stone-500">
                  {storeName(p.store_id) ?? "No store"} · {sectionName(p.section_id) ?? "Unsorted"}
                </span>
              </button>
            </li>
          ))}
      </ul>
      {open && open.item_id && (
        <LineSheet
          line={{ id: open.id, store_id: open.store_id, section_id: open.section_id, item: { name: open.item_name ?? "" } }}
          layout={layout}
          onClose={() => setOpen(null)}
          onSave={async (storeId, sectionId) => {
            await placeIngredient(recipeId, open.item_id!, storeId, sectionId);
            router.refresh();
          }}
        />
      )}
    </section>
  );
}

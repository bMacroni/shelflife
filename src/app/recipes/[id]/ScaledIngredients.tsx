"use client";

import { useState } from "react";
import { scaleLine } from "@/lib/scale";

const MULTIPLIERS = [0.5, 1, 2, 3];

/**
 * The ingredient list with a servings control, so the recipe can be read for more or fewer people.
 * This only changes what's shown. The amount bought for a day is set on that day in the Week tab.
 */
export function ScaledIngredients({
  lines,
  makes,
  initialServings,
}: {
  lines: { id: string; text: string }[];
  makes: number | null;
  /** Start from this many servings (a planned day's own number) instead of what the recipe makes. */
  initialServings?: number;
}) {
  const [servings, setServings] = useState((makes && initialServings) || makes || 0);
  const [multiplier, setMultiplier] = useState(1);
  const factor = makes ? servings / makes : multiplier;

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Ingredients</h2>
        {makes ? (
          <div className="flex items-center gap-1">
            <button type="button" className="btn-secondary h-9 w-9 px-0" aria-label="Fewer servings" onClick={() => setServings((n) => Math.max(1, n - 1))}>
              −
            </button>
            <span className="w-24 text-center text-sm">
              Serves <strong>{servings}</strong>
            </span>
            <button type="button" className="btn-secondary h-9 w-9 px-0" aria-label="More servings" onClick={() => setServings((n) => n + 1)}>
              +
            </button>
          </div>
        ) : (
          <div className="flex gap-1">
            {MULTIPLIERS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMultiplier(m)}
                className={`${multiplier === m ? "btn-primary" : "btn-secondary"} h-9 px-3 text-sm`}
              >
                {m === 0.5 ? "½" : m}×
              </button>
            ))}
          </div>
        )}
      </div>
      {factor !== 1 && (
        <p className="mb-2 text-sm text-amber-800">
          Amounts {makes ? `for ${servings} instead of ${makes}` : `times ${factor === 0.5 ? "½" : factor}`}. Cooking
          times and pan sizes in the steps aren&apos;t changed.
        </p>
      )}
      <ul className="card mb-6 divide-y divide-stone-100">
        {lines.map((l) => (
          <li key={l.id} className="px-4 py-2">
            {scaleLine(l.text, factor)}
          </li>
        ))}
      </ul>
    </>
  );
}

"use client";

import { useState, useTransition } from "react";
import { Icon } from "@/components/Icon";
import { scaleLine } from "@/lib/scale";
import { skipIngredient } from "../actions";

const MULTIPLIERS = [0.5, 1, 2, 3];

/**
 * The ingredient list with a servings control, so the recipe can be read for more or fewer people.
 * This only changes what's shown. The amount bought for a day is set on that day in the Week tab.
 */
export function ScaledIngredients({
  recipeId,
  lines: initialLines,
  makes,
  initialServings,
}: {
  recipeId: string;
  lines: { id: string; text: string; skip: boolean }[];
  makes: number | null;
  /** Start from this many servings (a planned day's own number) instead of what the recipe makes. */
  initialServings?: number;
}) {
  const [servings, setServings] = useState((makes && initialServings) || makes || 0);
  const [multiplier, setMultiplier] = useState(1);
  const factor = makes ? servings / makes : multiplier;
  const [lines, setLines] = useState(initialLines);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  // Turning a line off keeps it here to cook from, but leaves it off the shopping list.
  function toggle(id: string, skip: boolean) {
    setError(null);
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, skip } : l)));
    start(async () => {
      try {
        await skipIngredient(recipeId, id, skip);
      } catch {
        setLines((ls) => ls.map((l) => (l.id === id ? { ...l, skip: !skip } : l)));
        setError("That change didn't save. Check your connection and try again.");
      }
    });
  }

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
      {error && <p className="mb-2 rounded-2xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <ul className="card mb-2 divide-y divide-stone-100">
        {lines.map((l) => (
          <li key={l.id} className="flex items-center gap-2 py-1 pl-4 pr-1">
            <span className="flex-1 py-1">
              <span className={l.skip ? "text-stone-500 line-through" : ""}>{scaleLine(l.text, factor)}</span>
              {l.skip && <span className="ml-2 text-xs font-bold tracking-wider text-stone-500">NOT ON LIST</span>}
            </span>
            <button
              type="button"
              onClick={() => toggle(l.id, !l.skip)}
              aria-pressed={!l.skip}
              aria-label={l.skip ? `Put ${l.text} back on the shopping list` : `Keep ${l.text} off the shopping list`}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                l.skip ? "border-2 border-dashed border-stone-300 text-stone-500" : "bg-brand text-night"
              }`}
            >
              <Icon name={l.skip ? "plus" : "cart"} size={18} />
            </button>
          </li>
        ))}
      </ul>
      <p className="mb-6 text-xs text-stone-500">Tap the cart to keep an ingredient off the shopping list. Tap again to put it back.</p>
    </>
  );
}

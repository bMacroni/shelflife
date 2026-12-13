"use client";

import { useState } from "react";
import { parseRecipeText, pasteWarning } from "@/lib/recipe-text";
import { RecipeForm, type FormPreview } from "./RecipeForm";

/** Paste a recipe's text when a site won't let the app read the link. */
export function PasteRecipe({ url, planDate, initialText = "" }: { url: string; planDate: string; initialText?: string }) {
  const [text, setText] = useState(initialText);
  const [link, setLink] = useState(url);
  const [preview, setPreview] = useState<FormPreview | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  if (preview) {
    return (
      <div className="space-y-4">
        <p className="rounded-xl bg-amber-50 p-3 text-amber-800">
          {warning ?? "Here is what the app read. Fix anything that looks off, then save."}
        </p>
        <RecipeForm preview={preview} planDate={planDate} editSteps />
        <button type="button" className="btn-secondary w-full" onClick={() => setPreview(null)}>
          Back to the pasted text
        </button>
      </div>
    );
  }

  const read = () => {
    const r = parseRecipeText(text, link.trim());
    setWarning(pasteWarning(text, r));
    setPreview({
      source_url: link.trim(),
      title: r.title,
      image_url: null,
      servings: r.servings,
      prep_min: null,
      cook_min: null,
      ingredients: r.ingredients,
      steps: r.steps,
      import_method: "manual",
      needs_review: r.ingredients.length === 0,
      message: null,
    });
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1 text-sm text-stone-600">
        <p>Copy the recipe from its title down through the steps, and paste it below.</p>
        <p>
          On a phone, tap the site&apos;s <strong>Print Recipe</strong> button first. It shows just the recipe, so you can
          long-press, tap <strong>Select all</strong>, then <strong>Copy</strong>.
        </p>
      </div>
      <label className="block text-sm font-medium">
        Recipe text
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={12}
          placeholder="Paste the recipe here"
          className="input mt-1 text-sm"
          autoFocus
        />
      </label>
      <label className="block text-sm font-medium">
        Recipe link (optional)
        <input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" className="input mt-1" />
      </label>
      <button type="button" className="btn-primary w-full" disabled={!text.trim()} onClick={read}>
        Read the recipe
      </button>
    </div>
  );
}

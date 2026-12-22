"use client";

import Link from "next/link";
import { Icon } from "@/components/Icon";
import { useState } from "react";
import type { ImportPreview as Preview } from "@/app/api/import/route";
import { saveRecipe, updateRecipe } from "../actions";
import { stepsToLines } from "@/lib/recipe-text";

export type FormPreview = Omit<Preview, "import_method"> & {
  import_method: Preview["import_method"] | "manual";
  /** Starts the Zero Effort box ticked (a saved Zero Effort recipe, or "add one" from the Zero Effort group). */
  zero_effort?: boolean;
  /** Starts the Kid's Choice box ticked (a saved Kid's Choice recipe, or "add one" from the Kid's Choice group). */
  kids_choice?: boolean;
};

/** The editable preview shown before saving, for an imported link or pasted text. */
export function RecipeForm({
  preview,
  planDate,
  editSteps = false,
  recipeId,
}: {
  preview: FormPreview;
  planDate: string;
  editSteps?: boolean;
  /** Set when changing a saved recipe rather than saving a new one. */
  recipeId?: string;
}) {
  return (
    <form action={recipeId ? updateRecipe : saveRecipe} className="space-y-4">
      {recipeId && <input type="hidden" name="recipe_id" value={recipeId} />}
      {preview.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview.image_url} alt="" className="aspect-[4/3] w-full rounded-2xl object-cover" />
      )}
      <input type="hidden" name="source_url" value={preview.source_url} />
      <input type="hidden" name="image_url" value={preview.image_url ?? ""} />
      <input type="hidden" name="prep_min" value={preview.prep_min ?? ""} />
      <input type="hidden" name="cook_min" value={preview.cook_min ?? ""} />
      {!editSteps && <input type="hidden" name="steps" value={JSON.stringify(preview.steps)} />}
      <input type="hidden" name="import_method" value={preview.import_method} />
      <input type="hidden" name="needs_review" value={String(preview.needs_review)} />
      <input type="hidden" name="plan_date" value={planDate} />

      <label className="block text-sm font-medium">
        Title
        <input name="title" defaultValue={preview.title} className="input mt-1" required />
      </label>
      <label className="block text-sm font-medium">
        Servings
        <input name="servings" type="number" min={1} defaultValue={preview.servings ?? ""} className="input mt-1" />
      </label>
      <label className="card flex min-h-12 cursor-pointer items-center gap-3 px-5 py-3">
        <input
          type="checkbox"
          name="zero_effort"
          defaultChecked={Boolean(preview.zero_effort)}
          className="h-5 w-5 shrink-0 accent-amber"
        />
        <span className="flex-1">
          <span className="flex items-center gap-1 font-medium">
            <Icon name="bolt" size={18} filled className="text-amber" />
            Zero Effort
          </span>
          <span className="block text-sm text-stone-500">A low energy dinner. Keeps it with the others on the Recipes tab.</span>
        </span>
      </label>
      <label className="card flex min-h-12 cursor-pointer items-center gap-3 px-5 py-3">
        <input
          type="checkbox"
          name="kids_choice"
          defaultChecked={Boolean(preview.kids_choice)}
          className="h-5 w-5 shrink-0 accent-pink"
        />
        <span className="flex-1">
          <span className="flex items-center gap-1 font-medium">
            <Icon name="heart" size={18} filled className="text-pink" />
            Kid&apos;s Choice
          </span>
          <span className="block text-sm text-stone-500">The kids like it and eat it. Keeps it with the others on the Recipes tab.</span>
        </span>
      </label>
      <label className="block text-sm font-medium">
        Ingredients, one per line
        <textarea
          name="ingredients"
          rows={Math.max(6, preview.ingredients.length + 1)}
          defaultValue={preview.ingredients.join("\n")}
          placeholder="Paste the ingredients here, one per line"
          className="input mt-1 font-mono text-sm"
        />
      </label>
      {editSteps ? (
        <label className="block text-sm font-medium">
          Steps, one per line
          <textarea
            name="steps_text"
            rows={Math.max(4, preview.steps.length + 1)}
            defaultValue={stepsToLines(preview.steps).join("\n")}
            placeholder="Optional"
            className="input mt-1 text-sm"
          />
        </label>
      ) : (
        preview.steps.length > 0 && (
          <details className="card p-4">
            <summary className="font-medium">{preview.steps.length} steps</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
              {preview.steps.map((s, i) => (
                <li key={i}>{s.text}</li>
              ))}
            </ol>
          </details>
        )
      )}
      {hostOf(preview.source_url) && (
        <p className="text-sm text-stone-500">
          From{" "}
          <a href={preview.source_url} target="_blank" rel="noreferrer" className="underline">
            {hostOf(preview.source_url)}
          </a>
        </p>
      )}
      <div className="flex gap-2">
        <SaveButton planDate={planDate} />
        <Link href={recipeId ? `/recipes/${recipeId}` : "/recipes"} className="btn-secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function SaveButton({ planDate }: { planDate: string }) {
  const [saving, setSaving] = useState(false);
  return (
    <button className="btn-primary flex-1" onClick={() => setSaving(true)} aria-busy={saving}>
      {saving ? "Saving…" : planDate ? "Save and add to the day" : "Save"}
    </button>
  );
}

/** Link to the paste screen, keeping the recipe link and the planned day. */
export function pasteHref(url: string, planDate: string): string {
  const params = new URLSearchParams({ mode: "paste" });
  if (url) params.set("url", url);
  if (planDate) params.set("date", planDate);
  return `/recipes/import?${params}`;
}

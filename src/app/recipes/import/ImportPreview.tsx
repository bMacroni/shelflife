"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ImportPreview as Preview } from "@/app/api/import/route";
import { saveRecipe } from "../actions";

export function ImportPreview({ url, planDate }: { url: string; planDate: string }) {
  const router = useRouter();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }) })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data.existing_recipe_id) router.replace(`/recipes/${data.existing_recipe_id}`);
        else if (data.error) setError(data.error);
        else setPreview(data);
      })
      .catch(() => !cancelled && setError("Couldn't reach the app's server. Check your connection."));
    return () => {
      cancelled = true;
    };
  }, [url, router]);

  if (error) {
    return (
      <div className="space-y-3">
        <p className="rounded-xl bg-red-50 p-3 text-red-700">{error}</p>
        <Link href="/recipes" className="btn-secondary">
          Back
        </Link>
      </div>
    );
  }
  if (!preview) return <p className="text-stone-500">Reading the recipe…</p>;

  return (
    <form action={saveRecipe} className="space-y-4">
      {preview.message && <p className="rounded-xl bg-amber-50 p-3 text-amber-800">{preview.message}</p>}
      {preview.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview.image_url} alt="" className="aspect-[4/3] w-full rounded-2xl object-cover" />
      )}
      <input type="hidden" name="source_url" value={preview.source_url} />
      <input type="hidden" name="image_url" value={preview.image_url ?? ""} />
      <input type="hidden" name="prep_min" value={preview.prep_min ?? ""} />
      <input type="hidden" name="cook_min" value={preview.cook_min ?? ""} />
      <input type="hidden" name="steps" value={JSON.stringify(preview.steps)} />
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
      {preview.steps.length > 0 && (
        <details className="card p-4">
          <summary className="font-medium">{preview.steps.length} steps</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
            {preview.steps.map((s, i) => (
              <li key={i}>{s.text}</li>
            ))}
          </ol>
        </details>
      )}
      <p className="text-sm text-stone-500">
        From{" "}
        <a href={preview.source_url} target="_blank" rel="noreferrer" className="underline">
          {new URL(preview.source_url).hostname.replace(/^www\./, "")}
        </a>
      </p>
      <div className="flex gap-2">
        <SaveButton planDate={planDate} />
        <Link href="/recipes" className="btn-secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}

function SaveButton({ planDate }: { planDate: string }) {
  const [saving, setSaving] = useState(false);
  return (
    <button className="btn-primary flex-1" onClick={() => setSaving(true)} aria-busy={saving}>
      {saving ? "Saving…" : planDate ? "Save and add to the day" : "Save"}
    </button>
  );
}

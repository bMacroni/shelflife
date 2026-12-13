"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ImportPreview as Preview } from "@/app/api/import/route";
import { RecipeForm, pasteHref } from "./RecipeForm";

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
        <Link href={pasteHref(url, planDate)} className="btn-primary">
          Paste the recipe text instead
        </Link>
        <Link href="/recipes" className="btn-secondary">
          Back
        </Link>
      </div>
    );
  }
  if (!preview) return <p className="text-stone-500">Reading the recipe…</p>;

  return (
    <div className="space-y-4">
      {preview.message && <p className="rounded-xl bg-amber-50 p-3 text-amber-800">{preview.message}</p>}
      {preview.import_method === "link_only" && (
        <div className="card space-y-2 p-4">
          <p className="text-sm">
            Open the recipe on your phone, copy it (title through the steps), and paste it here. The app will sort it into ingredients and steps.
          </p>
          <Link href={pasteHref(preview.source_url, planDate)} className="btn-primary w-full">
            Paste the recipe text instead
          </Link>
        </div>
      )}
      <RecipeForm preview={preview} planDate={planDate} />
    </div>
  );
}

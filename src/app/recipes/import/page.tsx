import Link from "next/link";
import { Page } from "@/components/TabBar";
import { ImportPreview } from "./ImportPreview";
import { PasteRecipe } from "./PasteRecipe";

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ url?: string; date?: string; mode?: string; text?: string }> }) {
  const { url, date, mode, text } = await searchParams;
  const planDate = date ?? "";
  if (mode === "paste") {
    return (
      <Page title="Paste a recipe" tone="coral">
        <PasteRecipe url={url ?? ""} planDate={planDate} initialText={text ?? ""} />
      </Page>
    );
  }
  return (
    <Page title="Import recipe" tone="coral">
      {url ? (
        <ImportPreview url={url} planDate={planDate} />
      ) : (
        <div className="space-y-3">
          <p>Paste a recipe link on the Recipes tab to start.</p>
          <Link href={`/recipes/import?mode=paste${planDate ? `&date=${planDate}` : ""}`} className="btn-secondary">
            Or paste a recipe&apos;s text
          </Link>
        </div>
      )}
    </Page>
  );
}

import { Page } from "@/components/TabBar";
import { ImportPreview } from "./ImportPreview";

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ url?: string; date?: string }> }) {
  const { url, date } = await searchParams;
  return (
    <Page title="Import recipe">
      {url ? <ImportPreview url={url} planDate={date ?? ""} /> : <p>Paste a recipe link on the Recipes tab to start.</p>}
    </Page>
  );
}

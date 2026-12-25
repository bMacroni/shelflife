import Link from "next/link";
import { Page } from "@/components/TabBar";
import { aiEnabled } from "@/lib/ai";
import { loadLayout, requireHousehold } from "@/lib/household";
import { ReceiptCapture } from "./ReceiptCapture";

// Reading a receipt photo takes the AI around 10 to 30 seconds.
export const maxDuration = 60;

export default async function NewReceiptPage({ searchParams }: { searchParams: Promise<{ store?: string }> }) {
  const { store } = await searchParams;
  const { household } = await requireHousehold();
  const layout = await loadLayout(household.id);
  const stores = layout.stores.filter((s) => !s.is_either).map((s) => ({ id: s.id, name: s.name }));

  return (
    <Page
      title="Receipt"
      tone="lilac"
      action={
        <Link href="/more/receipts" className="text-brand">
          Cancel
        </Link>
      }
    >
      {aiEnabled() ? (
        <ReceiptCapture stores={stores} initialStore={stores.some((s) => s.id === store) ? store! : ""} />
      ) : (
        <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">
          Reading receipts needs the AI key (ANTHROPIC_API_KEY) set in Vercel, the same key recipe imports use.
        </p>
      )}
    </Page>
  );
}

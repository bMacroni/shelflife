import Link from "next/link";
import { notFound } from "next/navigation";
import { Page } from "@/components/TabBar";
import { query } from "@/lib/db";
import { loadLayout, requireHousehold } from "@/lib/household";
import { loadReceipt } from "@/lib/receipts";
import { removeReceipt, saveReceiptEdits } from "../actions";
import { ReceiptEditor } from "./ReceiptEditor";

export default async function ReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const { id } = await params;
  const { new: justRead } = await searchParams;
  const { household } = await requireHousehold();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [found, layout, items] = await Promise.all([
    loadReceipt(household.id, id),
    loadLayout(household.id),
    query<{ name: string }>("select name from item where household_id = $1 order by name", [household.id]),
  ]);
  if (!found) notFound();
  const stores = layout.stores.filter((s) => !s.is_either).map((s) => ({ id: s.id, name: s.name }));

  return (
    <Page
      title="Check receipt"
      tone="lilac"
      action={
        <Link href="/more/receipts" className="text-brand">
          Back
        </Link>
      }
    >
      <p className="mb-4 text-sm text-stone-500">
        {justRead
          ? "Here's what Shelf Life read. Fix anything that's off, then save. "
          : "Change anything that's off, then save. "}
        Each line&apos;s name is the grocery item it is, so its price shows on the list next time. Clear a name to stop
        tracking that line.
      </p>
      <ReceiptEditor
        receipt={found.receipt}
        lines={found.lines}
        stores={stores}
        itemNames={items.map((i) => i.name)}
        save={saveReceiptEdits}
      />
      <form action={removeReceipt} className="mt-8 text-center">
        <input type="hidden" name="id" value={found.receipt.id} />
        <button className="text-sm text-red-700 underline">Delete this receipt</button>
      </form>
    </Page>
  );
}

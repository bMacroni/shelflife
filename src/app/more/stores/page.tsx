import Link from "next/link";
import { Page } from "@/components/TabBar";
import { sectionsInOrder } from "@/lib/grouping";
import { loadLayout, requireHousehold } from "@/lib/household";
import { AddStore } from "./AddStore";
import { StoreOrder } from "./StoreOrder";

export default async function StoresPage({ searchParams }: { searchParams: Promise<{ store?: string }> }) {
  const { store } = await searchParams;
  const { household } = await requireHousehold();
  const layout = await loadLayout(household.id);
  const stores = layout.stores
    .filter((s) => !s.is_either) // "Either" items follow the order of the store you're in
    .map((s) => ({ id: s.id, name: s.name, sections: sectionsInOrder(layout, s.id).map(({ id, name }) => ({ id, name })) }));

  return (
    <Page
      title="Stores"
      tone="lilac"
      action={
        <Link href="/more" className="text-brand">
          Done
        </Link>
      }
    >
      <AddStore />
      <p className="mb-4 text-sm text-stone-500">
        Put each store&apos;s sections in the order you walk them. Shop mode lists items in this order.
      </p>
      <StoreOrder
        key={stores.map((s) => s.id).join()}
        stores={stores}
        initialStoreId={stores.some((s) => s.id === store) ? store! : stores[0]?.id}
      />
    </Page>
  );
}

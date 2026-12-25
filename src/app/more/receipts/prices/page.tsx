import Link from "next/link";
import { Page } from "@/components/TabBar";
import { loadLayout, requireHousehold } from "@/lib/household";
import { formatCents } from "@/lib/prices";
import { loadPricedItems } from "@/lib/receipts";
import { formatShortDate } from "@/lib/week";

export default async function PriceCheckPage() {
  const { household } = await requireHousehold();
  const [{ book, names }, layout] = await Promise.all([loadPricedItems(household.id), loadLayout(household.id)]);
  const stores = layout.stores.filter((s) => !s.is_either);

  return (
    <Page
      title="Price check"
      tone="lilac"
      action={
        <Link href="/more/receipts" className="text-brand">
          Back
        </Link>
      }
    >
      <p className="mb-4 text-sm text-stone-500">
        The last price paid for each item, from your receipts. The lower price is lit up when both stores have one.
      </p>
      {names.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-stone-300 p-4 text-stone-500">
          Nothing priced yet. Snap a receipt after your next shop.
        </p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-stone-500">
                <th className="px-4 py-3 font-bold">Item</th>
                {stores.map((s) => (
                  <th key={s.id} className="px-3 py-3 text-right font-bold">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {names.map((item) => {
                const prices = book[item.id] ?? {};
                const known = stores.map((s) => prices[s.id]?.cents).filter((c): c is number => c != null);
                const low = known.length > 1 ? Math.min(...known) : null;
                return (
                  <tr key={item.id}>
                    <td className="px-4 py-3 font-medium">{item.name}</td>
                    {stores.map((s) => {
                      const p = prices[s.id];
                      return (
                        <td key={s.id} className="px-3 py-3 text-right">
                          {p ? (
                            <>
                              <span className={p.cents === low ? "font-bold text-brand" : ""}>{formatCents(p.cents)}</span>
                              <span className="block text-xs text-stone-500">{formatShortDate(p.date)}</span>
                            </>
                          ) : (
                            <span className="text-stone-400">–</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Page>
  );
}

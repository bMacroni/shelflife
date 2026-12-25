import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Page } from "@/components/TabBar";
import { requireHousehold } from "@/lib/household";
import { formatCents } from "@/lib/prices";
import { listReceipts, receiptTotal, type ReceiptSummary } from "@/lib/receipts";
import { formatShortDate, todayIn } from "@/lib/week";

function monthName(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
}

/** Spending for one month, by store. */
function MonthSpend({ month, receipts }: { month: string; receipts: ReceiptSummary[] }) {
  const inMonth = receipts.filter((r) => r.purchased_on.startsWith(month));
  const byStore = new Map<string, number>();
  for (const r of inMonth) {
    const name = r.store_name ?? "Other";
    byStore.set(name, (byStore.get(name) ?? 0) + receiptTotal(r));
  }
  const total = [...byStore.values()].reduce((a, b) => a + b, 0);
  return (
    <div className="card p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-stone-500">{monthName(month)}</p>
      <p className="font-display text-3xl font-extrabold">{formatCents(total)}</p>
      {byStore.size === 0 ? (
        <p className="mt-1 text-sm text-stone-500">No receipts yet</p>
      ) : (
        <ul className="mt-1 text-sm text-stone-500">
          {[...byStore].map(([store, cents]) => (
            <li key={store} className="flex justify-between gap-2">
              <span className="truncate">{store}</span>
              <span>{formatCents(cents)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function ReceiptsPage() {
  const { household } = await requireHousehold();
  const receipts = await listReceipts(household.id, 100);
  const today = todayIn(household.time_zone);
  const thisMonth = today.slice(0, 7);
  const [y, m] = thisMonth.split("-").map(Number);
  const lastMonth = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;

  return (
    <Page
      title="Receipts"
      tone="lilac"
      action={
        <Link href="/more" className="text-brand">
          Done
        </Link>
      }
    >
      <Link href="/more/receipts/new" className="btn-primary mb-5 w-full">
        <Icon name="camera" size={18} />
        Snap a receipt
      </Link>

      <div className="mb-3 grid grid-cols-2 gap-2">
        <MonthSpend month={thisMonth} receipts={receipts} />
        <MonthSpend month={lastMonth} receipts={receipts} />
      </div>
      <Link href="/more/receipts/prices" className="card mb-6 flex min-h-14 items-center justify-between gap-3 px-4 py-3">
        <span>
          <span className="block font-medium">Price check</span>
          <span className="block text-sm text-stone-500">What each item last cost at each store</span>
        </span>
        <Icon name="chevronRight" size={18} />
      </Link>

      {receipts.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-stone-300 p-4 text-stone-500">
          No receipts yet. After a shop, snap the receipt and Shelf Life remembers what each item cost. Prices then show on
          the List tab and in Shop mode.
        </p>
      ) : (
        <ul className="card divide-y divide-stone-100">
          {receipts.map((r) => (
            <li key={r.id}>
              <Link href={`/more/receipts/${r.id}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block font-medium">
                    {r.store_name ?? "Store not set"} · {formatShortDate(r.purchased_on)}
                  </span>
                  <span className="block text-sm text-stone-500">
                    {r.lines} line{r.lines === 1 ? "" : "s"}
                    {!r.reviewed && <span className="ml-2 font-semibold text-amber-600">check it</span>}
                  </span>
                </span>
                <span className="font-display text-lg font-extrabold">{formatCents(receiptTotal(r))}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

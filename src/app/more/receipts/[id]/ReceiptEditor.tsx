"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "@/components/Icon";
import { formatCents, moneyInput, parseMoney } from "@/lib/prices";
import type { Receipt, ReceiptLine } from "@/lib/receipts";

type Row = { key: string; text: string; name: string; price: string; count: number };

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button className="btn-primary w-full" disabled={pending}>
      <Icon name="check" size={18} />
      {pending ? "Saving…" : "Save receipt"}
    </button>
  );
}

export function ReceiptEditor({
  receipt,
  lines,
  stores,
  itemNames,
  save,
}: {
  receipt: Receipt;
  lines: ReceiptLine[];
  stores: { id: string; name: string }[];
  itemNames: string[];
  save: (formData: FormData) => Promise<void>;
}) {
  const [rows, setRows] = useState<Row[]>(
    lines.map((l) => ({ key: l.id, text: l.text, name: l.name ?? "", price: moneyInput(l.price_cents), count: l.count })),
  );
  const [total, setTotal] = useState(moneyInput(receipt.total_cents));
  const known = new Set(itemNames.map((n) => n.toLowerCase()));
  const sum = rows.reduce((s, r) => s + (parseMoney(r.price) ?? 0), 0);
  const printed = parseMoney(total);
  const tax = receipt.tax_cents ?? 0;
  // Lines plus tax should come to the printed total. A gap usually means a missed or misread line.
  const gap = printed == null ? 0 : printed - (sum + tax);

  const update = (key: string, change: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...change } : r)));

  return (
    <form action={save}>
      <input type="hidden" name="id" value={receipt.id} />
      <datalist id="receipt-items">
        {itemNames.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>

      <div className="mb-4 grid grid-cols-2 gap-2">
        <label className="text-sm font-semibold">
          Store
          <select name="store_id" defaultValue={receipt.store_id ?? ""} className="input mt-1">
            <option value="">Not set</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Date
          <input type="date" name="date" defaultValue={receipt.purchased_on} className="input mt-1" required />
        </label>
      </div>

      <ul className="card mb-3 divide-y divide-stone-100">
        {rows.map((r) => {
          const isNew = r.name.trim() !== "" && !known.has(r.name.trim().toLowerCase());
          return (
            <li key={r.key} className="p-3">
              <input type="hidden" name="text" value={r.text} />
              <input type="hidden" name="count" value={r.count} />
              <p className="mb-1 flex items-center gap-2 font-mono text-xs text-stone-500">
                <span className="truncate">{r.text}</span>
                {r.count > 1 && <span className="shrink-0">×{r.count}</span>}
                {isNew && <span className="shrink-0 font-sans font-semibold text-amber-600">new item</span>}
                {!r.name.trim() && <span className="shrink-0 font-sans font-semibold text-stone-400">not tracked</span>}
              </p>
              <div className="flex gap-2">
                <input
                  name="name"
                  value={r.name}
                  onChange={(e) => update(r.key, { name: e.target.value })}
                  list="receipt-items"
                  placeholder="Not tracked"
                  aria-label={`Item for ${r.text}`}
                  className="input min-w-0 flex-1"
                />
                <input
                  name="price"
                  value={r.price}
                  onChange={(e) => update(r.key, { price: e.target.value })}
                  inputMode="decimal"
                  aria-label={`Price for ${r.text}`}
                  className="input w-24 shrink-0 text-right"
                />
                <button
                  type="button"
                  className="flex h-12 w-10 shrink-0 items-center justify-center text-stone-500"
                  onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                  aria-label={`Remove ${r.text}`}
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="btn-secondary mb-5 w-full"
        onClick={() => setRows((rs) => [...rs, { key: `new-${Date.now()}`, text: "", name: "", price: "", count: 1 }])}
      >
        <Icon name="plus" size={18} />
        Add a line
      </button>

      <div className="card mb-5 p-4">
        <div className="flex items-center justify-between text-sm">
          <span>Lines add up to</span>
          <span className="font-semibold">{formatCents(sum)}</span>
        </div>
        {tax > 0 && (
          <div className="mt-1 flex items-center justify-between text-sm text-stone-500">
            <span>Tax</span>
            <span>{formatCents(tax)}</span>
          </div>
        )}
        <label className="mt-3 flex items-center justify-between gap-3 font-semibold">
          Receipt total
          <input
            name="total"
            value={total}
            onChange={(e) => setTotal(e.target.value)}
            inputMode="decimal"
            placeholder="0.00"
            className="input w-28 text-right"
          />
        </label>
        {Math.abs(gap) >= 5 && (
          <p className="mt-3 text-sm text-amber-700">
            The lines are {formatCents(Math.abs(gap))} {gap > 0 ? "less" : "more"} than the total. A line may be missing or
            misread.
          </p>
        )}
      </div>
      <SaveButton />
    </form>
  );
}

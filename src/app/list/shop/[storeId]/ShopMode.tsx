"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { LineSheet, useLongPress } from "@/components/LineSheet";
import { LiveRefresh } from "@/components/LiveRefresh";
import { sectionsInOrder, type LayoutData } from "@/lib/grouping";
import type { ListLine } from "@/lib/list";
import { fetchLines, moveToStore, setChecked } from "../../actions";

/** Full-screen shopping for one store: its items by section in walking order, then the "Either" items. */
export function ShopMode({
  storeId,
  listId,
  week,
  layout,
  initialLines,
}: {
  storeId: string;
  listId: string;
  week: string;
  layout: LayoutData;
  initialLines: ListLine[];
}) {
  const [lines, setLines] = useState(initialLines);
  const [editing, setEditing] = useState<ListLine | null>(null);
  const store = layout.stores.find((s) => s.id === storeId)!;
  const either = layout.stores.find((s) => s.is_either);
  const otherStore = layout.stores.find((s) => !s.is_either && s.id !== storeId);

  const reload = useCallback(async () => {
    setLines(await fetchLines(listId));
  }, [listId]);

  async function toggle(line: ListLine) {
    const checked = !line.checked;
    setLines((ls) => ls.map((l) => (l.id === line.id ? { ...l, checked } : l)));
    try {
      await setChecked(line.id, checked);
    } catch {
      setLines((ls) => ls.map((l) => (l.id === line.id ? { ...l, checked: !checked } : l)));
    }
  }

  async function moveToOther(line: ListLine) {
    if (!otherStore) return;
    setLines((ls) => ls.map((l) => (l.id === line.id ? { ...l, store_id: otherStore.id } : l)));
    await moveToStore(line.id, otherStore.id);
  }

  const visible = lines.filter((l) => !l.have_it);
  const groups = [store, ...(either ? [either] : [])].map((s) => ({
    store: s,
    sections: sectionsInOrder(layout, store.id)
      .map((section) => ({
        section,
        lines: visible
          .filter((l) => l.store_id === s.id && l.section_id === section.id)
          .sort((a, b) => (a.checked === b.checked ? a.item.name.localeCompare(b.item.name) : a.checked ? 1 : -1)),
      }))
      .filter((g) => g.lines.length > 0),
  }));
  const remaining = groups.flatMap((g) => g.sections.flatMap((s) => s.lines)).filter((l) => !l.checked).length;
  const unsorted = visible.filter((l) => !l.store_id || !l.section_id);

  return (
    <main className="mx-auto max-w-xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-10">
      {/* The other shopper's check-offs show up within a few seconds. */}
      <LiveRefresh scope="list" id={listId} every={3000} onChange={reload} />
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{store.name}</h1>
          <p className="text-sm text-stone-500">{remaining === 0 ? "All done here" : `${remaining} left`}</p>
        </div>
        <div className="flex gap-2">
          {otherStore && (
            <Link href={`/list/shop/${otherStore.id}?week=${week}`} className="btn-secondary text-sm">
              {otherStore.name}
            </Link>
          )}
          <Link href={`/list?week=${week}`} className="btn-secondary text-sm">
            Done
          </Link>
        </div>
      </header>

      {unsorted.length > 0 && (
        <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          {unsorted.length} item{unsorted.length === 1 ? " isn't" : "s aren't"} placed yet. Open the List tab to sort them.
        </p>
      )}

      {groups.map(({ store: s, sections }) =>
        sections.length === 0 ? null : (
          <section key={s.id} className="mb-6">
            {s.is_either && <h2 className="mb-2 text-lg font-bold">Either store</h2>}
            {sections.map(({ section, lines: sectionLines }) => (
              <div key={section.id} className="mb-4">
                <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-stone-500">{section.name}</h3>
                <ul className="card divide-y divide-stone-100">
                  {sectionLines.map((line) => (
                    <ShopRow
                      key={line.id}
                      line={line}
                      otherStoreName={otherStore?.name}
                      onToggle={() => toggle(line)}
                      onMove={() => moveToOther(line)}
                      onEdit={() => setEditing(line)}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ),
      )}

      {editing && (
        <LineSheet
          line={editing}
          layout={layout}
          onClose={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </main>
  );
}

function ShopRow({
  line,
  otherStoreName,
  onToggle,
  onMove,
  onEdit,
}: {
  line: ListLine;
  otherStoreName?: string;
  onToggle: () => void;
  onMove: () => void;
  onEdit: () => void;
}) {
  const press = useLongPress(onEdit);
  return (
    <li className="flex select-none items-center">
      <button
        className="flex min-h-16 flex-1 items-center gap-4 px-4 py-3 text-left"
        {...press}
        onClick={() => !press.wasLongPress() && onToggle()}
        aria-pressed={line.checked}
      >
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 text-xl ${
            line.checked ? "border-brand bg-brand text-white" : "border-stone-400"
          }`}
          aria-hidden
        >
          {line.checked ? "✓" : ""}
        </span>
        <span className={`text-lg ${line.checked ? "text-stone-400 line-through" : ""}`}>
          {line.item.name}
          {line.quantity_text && <span className="text-stone-500">, {line.quantity_text}</span>}
        </span>
      </button>
      {otherStoreName && !line.checked && (
        <button className="px-3 py-3 text-xs text-stone-500" onClick={onMove} aria-label={`Move to ${otherStoreName}`}>
          Out? → {otherStoreName}
        </button>
      )}
    </li>
  );
}

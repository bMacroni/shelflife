"use client";

import { useState, useTransition } from "react";
import { LineSheet, useLongPress } from "@/components/LineSheet";
import { groupByStore, type LayoutData } from "@/lib/grouping";
import type { ListLine } from "@/lib/list";
import { setHaveIt } from "./actions";

export function ListView({
  lines,
  layout,
  mealTitles,
}: {
  lines: ListLine[];
  layout: LayoutData;
  mealTitles: Record<string, string>;
}) {
  const [editing, setEditing] = useState<ListLine | null>(null);
  const [showHave, setShowHave] = useState(false);
  const active = lines.filter((l) => !l.have_it);
  const have = lines.filter((l) => l.have_it);
  const { unsorted, stores } = groupByStore(active, layout);

  return (
    <>
      {unsorted.length > 0 && (
        <section className="mb-5">
          <h2 className="mb-1 font-semibold text-amber-800">Unsorted · press and hold to place</h2>
          <Lines lines={unsorted} mealTitles={mealTitles} onEdit={setEditing} />
        </section>
      )}
      {stores.map((store) => (
        <section key={store.storeId} className="mb-5">
          <h2 className="mb-2 text-lg font-bold">{store.name}</h2>
          {store.sections.map((section) => (
            <div key={section.sectionId} className="mb-3">
              <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-stone-500">{section.name}</h3>
              <Lines lines={section.lines} mealTitles={mealTitles} onEdit={setEditing} />
            </div>
          ))}
        </section>
      ))}
      {active.length === 0 && <p className="text-stone-500">Nothing on the list yet. Plan a meal or add a staple.</p>}
      {have.length > 0 && (
        <section className="mt-6">
          <button className="text-sm text-stone-500 underline" onClick={() => setShowHave(!showHave)}>
            {have.length} skipped this week (already have them)
          </button>
          {showHave && <Lines lines={have} mealTitles={mealTitles} onEdit={setEditing} />}
        </section>
      )}
      {editing && <LineSheet line={editing} layout={layout} onClose={() => setEditing(null)} />}
    </>
  );
}

function Lines({
  lines,
  mealTitles,
  onEdit,
}: {
  lines: ListLine[];
  mealTitles: Record<string, string>;
  onEdit: (l: ListLine) => void;
}) {
  return (
    <ul className="card divide-y divide-stone-100">
      {lines.map((line) => (
        <Row key={line.id} line={line} mealTitles={mealTitles} onEdit={onEdit} />
      ))}
    </ul>
  );
}

function Row({ line, mealTitles, onEdit }: { line: ListLine; mealTitles: Record<string, string>; onEdit: (l: ListLine) => void }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const press = useLongPress(() => onEdit(line));
  const meals = line.sources.map((id) => mealTitles[id]).filter(Boolean);

  return (
    <li className="select-none">
      <button
        className="flex min-h-12 w-full items-center gap-2 px-4 py-2 text-left"
        {...press}
        onClick={() => !press.wasLongPress() && setOpen(!open)}
      >
        <span className={`flex-1 ${line.checked ? "text-stone-400 line-through" : ""}`}>
          {line.item.name}
          {line.quantity_text && <span className="text-stone-500">, {line.quantity_text}</span>}
        </span>
        {!line.item.confirmed && line.item.source === "ai" && (
          <span className="h-2 w-2 rounded-full bg-amber-500" title="Guessed placement" aria-label="Guessed placement" />
        )}
        {line.origin === "staple" && <span className="text-xs text-stone-400">staple</span>}
      </button>
      {open && (
        <div className="space-y-2 px-4 pb-3 text-sm">
          {meals.length > 0 && <p className="text-stone-600">For: {meals.join(", ")}</p>}
          <div className="flex gap-2">
            <button className="btn-secondary text-sm" disabled={pending} onClick={() => start(() => setHaveIt(line.id, !line.have_it))}>
              {line.have_it ? "Put back on the list" : "Have it this week"}
            </button>
            <button className="btn-secondary text-sm" onClick={() => onEdit(line)}>
              Change store or section
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

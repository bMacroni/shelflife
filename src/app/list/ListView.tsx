"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { LineSheet, useLongPress } from "@/components/LineSheet";
import { SwipeRow } from "@/components/SwipeRow";
import { groupByStore, type LayoutData } from "@/lib/grouping";
import type { ListLine } from "@/lib/list";
import { removeFromList, setHaveIt } from "./actions";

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
  // "Have it" marks shown right away, before the server answers.
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  // Lines removed on this phone, hidden right away.
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [undo, setUndo] = useState<{ line: ListLine; haveIt: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [, start] = useTransition();

  // Once the server's lines agree with a mark, the mark isn't needed any more.
  useEffect(() => {
    setMarks((m) => {
      const left = Object.fromEntries(Object.entries(m).filter(([id, v]) => lines.find((l) => l.id === id)?.have_it !== v));
      return Object.keys(left).length === Object.keys(m).length ? m : left;
    });
  }, [lines]);
  useEffect(() => () => clearTimeout(undoTimer.current), []);

  const shown = lines
    .filter((l) => !removed.has(l.id))
    .map((l) => (l.id in marks ? { ...l, have_it: marks[l.id] } : l));
  const active = shown.filter((l) => !l.have_it);
  const have = shown.filter((l) => l.have_it);
  const { unsorted, stores } = groupByStore(active, layout);

  function mark(line: ListLine, haveIt: boolean, offerUndo = true) {
    setError(null);
    setMarks((m) => ({ ...m, [line.id]: haveIt }));
    clearTimeout(undoTimer.current);
    if (offerUndo) {
      setUndo({ line, haveIt });
      undoTimer.current = setTimeout(() => setUndo(null), 5000);
    } else {
      setUndo(null);
    }
    start(async () => {
      try {
        await setHaveIt(line.id, haveIt);
      } catch {
        setMarks((m) => ({ ...m, [line.id]: !haveIt }));
        setError(`${line.item.name} didn't save. Check your connection and try again.`);
      }
    });
  }

  function remove(line: ListLine, meals: string[]) {
    const name = line.item.name;
    const question =
      line.origin === "recipe"
        ? `Remove "${name}" from the list and from ${meals.length ? meals.join(", ") : "this week's recipes"}? It won't come back for ${meals.length === 1 ? "that recipe" : "those recipes"}.`
        : line.origin === "staple"
          ? `Remove "${name}" from the list and from your staples?`
          : `Remove "${name}" from this list?`;
    if (!window.confirm(question)) return;
    setError(null);
    setUndo(null);
    setRemoved((r) => new Set(r).add(line.id));
    start(async () => {
      try {
        await removeFromList(line.id);
      } catch {
        setRemoved((r) => {
          const next = new Set(r);
          next.delete(line.id);
          return next;
        });
        setError(`${name} wasn't removed. Check your connection and try again.`);
      }
    });
  }

  return (
    <>
      {unsorted.length > 0 && (
        <section className="mb-5">
          <h2 className="mb-1 font-semibold text-amber-800">Unsorted · press and hold to place</h2>
          <Lines lines={unsorted} mealTitles={mealTitles} onEdit={setEditing} onMark={mark} onRemove={remove} />
        </section>
      )}
      {stores.map((store) => (
        <section key={store.storeId} className="mb-5">
          <h2 className="mb-2 text-lg font-bold">{store.name}</h2>
          {store.sections.map((section) => (
            <div key={section.sectionId} className="mb-3">
              <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-stone-500">{section.name}</h3>
              <Lines lines={section.lines} mealTitles={mealTitles} onEdit={setEditing} onMark={mark} onRemove={remove} />
            </div>
          ))}
        </section>
      ))}
      {active.length === 0 && <p className="text-stone-500">Nothing on the list yet. Plan a meal or add a staple.</p>}
      {active.length > 0 && <p className="mb-2 text-center text-xs text-stone-400">Swipe an item left if you already have it.</p>}
      {have.length > 0 && (
        <section className="mt-6">
          <button className="text-sm text-stone-500 underline" onClick={() => setShowHave(!showHave)}>
            {have.length} skipped this week (already have them)
          </button>
          {showHave && <Lines lines={have} mealTitles={mealTitles} onEdit={setEditing} onMark={mark} onRemove={remove} />}
        </section>
      )}
      {editing && <LineSheet line={editing} layout={layout} onClose={() => setEditing(null)} />}
      {(undo || error) && (
        <div className="fixed inset-x-0 bottom-20 z-20 mx-auto flex max-w-xl px-4" role="status">
          <div className="flex w-full items-center justify-between gap-3 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-night shadow-lg">
            <span>
              {error ?? (undo!.haveIt ? `${undo!.line.item.name}: have it this week` : `${undo!.line.item.name} is back on the list`)}
            </span>
            {!error && (
              <button className="font-bold text-night underline" onClick={() => mark(undo!.line, !undo!.haveIt, false)}>
                Undo
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

type Mark = (line: ListLine, haveIt: boolean) => void;
type Remove = (line: ListLine, meals: string[]) => void;

function Lines({
  lines,
  mealTitles,
  onEdit,
  onMark,
  onRemove,
}: {
  lines: ListLine[];
  mealTitles: Record<string, string>;
  onEdit: (l: ListLine) => void;
  onMark: Mark;
  onRemove: Remove;
}) {
  return (
    <ul className="card divide-y divide-stone-100 overflow-hidden">
      {lines.map((line) => (
        <Row key={line.id} line={line} mealTitles={mealTitles} onEdit={onEdit} onMark={onMark} onRemove={onRemove} />
      ))}
    </ul>
  );
}

function Row({
  line,
  mealTitles,
  onEdit,
  onMark,
  onRemove,
}: {
  line: ListLine;
  mealTitles: Record<string, string>;
  onEdit: (l: ListLine) => void;
  onMark: Mark;
  onRemove: Remove;
}) {
  const [open, setOpen] = useState(false);
  const press = useLongPress(() => onEdit(line));
  const meals = line.sources.map((id) => mealTitles[id]).filter(Boolean);

  return (
    <li className="select-none">
      <SwipeRow label={line.have_it ? "Put back" : "Have it"} onSwipe={() => onMark(line, !line.have_it)}>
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
          {line.from_last_week && <span className="text-xs text-stone-400">from last week</span>}
        </button>
      </SwipeRow>
      {open && (
        <div className="space-y-2 px-4 pb-3 text-sm">
          {meals.length > 0 && <p className="text-stone-600">For: {meals.join(", ")}</p>}
          <div className="flex flex-wrap gap-2">
            <button className="btn-secondary text-sm" onClick={() => onMark(line, !line.have_it)}>
              {line.have_it ? "Put back on the list" : "Have it this week"}
            </button>
            <button className="btn-secondary text-sm" onClick={() => onEdit(line)}>
              Change store or section
            </button>
            <button className="btn-secondary text-sm text-red-700" onClick={() => onRemove(line, meals)}>
              Remove
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

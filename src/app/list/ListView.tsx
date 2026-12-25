"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { FoodPicture } from "@/components/FoodPicture";
import { Icon } from "@/components/Icon";
import { LineSheet, useLongPress } from "@/components/LineSheet";
import { useLiveList } from "@/components/useLiveList";
import { groupByStore, type LayoutData } from "@/lib/grouping";
import type { ListLine } from "@/lib/list";
import { estimateTotal, expectedPrice, formatCents, type PriceBook } from "@/lib/prices";
import { formatShortDate } from "@/lib/week";
import { removeFromList, setChecked, setHaveIt } from "./actions";

// Store banners and section chips cycle through the Night Market colors.
const STORE_TONES = ["bg-brand text-night", "bg-coral text-night", "bg-day-tue text-white", "bg-lilac text-night"];
const SECTION_TONES = ["bg-pink", "bg-amber", "bg-lilac", "bg-coral", "bg-day-sat", "bg-brand"];

export function ListView({
  listId,
  version,
  lines: serverLines,
  carriedIds,
  layout,
  mealTitles,
  week,
  prices,
}: {
  listId: string;
  version: string;
  lines: ListLine[];
  carriedIds: string[];
  layout: LayoutData;
  mealTitles: Record<string, string>;
  week: string;
  /** Last prices from receipts, to show what the list should cost. */
  prices: PriceBook;
}) {
  const [editing, setEditing] = useState<ListLine | null>(null);
  const [menu, setMenu] = useState<ListLine | null>(null);
  // Tiles marked "have it" on this visit stay in place (lit up), so a second tap can put them back.
  const [lit, setLit] = useState<Set<string>>(new Set());
  const [showHave, setShowHave] = useState(false);
  // "Have it" marks shown right away, before the server answers.
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  // Items taken out of the cart on this phone, shown right away.
  const [unchecks, setUnchecks] = useState<Set<string>>(new Set());
  // Lines removed on this phone, hidden right away.
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [undo, setUndo] = useState<{ line: ListLine; haveIt: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [, start] = useTransition();

  // Lines from the other phone, newer than the page. Fresh lines from the server replace them.
  const [live, setLive] = useState<{ lines: ListLine[]; base: ListLine[] } | null>(null);
  const lines = live && live.base === serverLines ? live.lines : serverLines;
  const carried = useRef(new Set(carriedIds));
  carried.current = new Set(carriedIds);
  const saved = useLiveList(listId, version, (fresh) =>
    setLive({
      base: serverLines,
      lines: fresh.map((l) => ({ ...l, from_last_week: l.origin === "one_off" && carried.current.has(l.item_id) })),
    }),
  );

  // Once the server's lines agree with a mark, the mark isn't needed any more.
  useEffect(() => {
    setMarks((m) => {
      const left = Object.fromEntries(Object.entries(m).filter(([id, v]) => lines.find((l) => l.id === id)?.have_it !== v));
      return Object.keys(left).length === Object.keys(m).length ? m : left;
    });
  }, [lines]);
  useEffect(() => {
    setUnchecks((u) => {
      const left = [...u].filter((id) => lines.find((l) => l.id === id)?.checked);
      return left.length === u.size ? u : new Set(left);
    });
  }, [lines]);
  useEffect(() => () => clearTimeout(undoTimer.current), []);

  const shown = lines
    .filter((l) => !removed.has(l.id))
    .map((l) => (l.id in marks ? { ...l, have_it: marks[l.id] } : l))
    .map((l) => (unchecks.has(l.id) ? { ...l, checked: false } : l));
  const active = shown.filter((l) => !l.have_it || lit.has(l.id));
  const have = shown.filter((l) => l.have_it && !lit.has(l.id));
  const left = active.filter((l) => !l.have_it && !l.checked).length;
  const { unsorted, stores } = groupByStore(active, layout);

  function mark(line: ListLine, haveIt: boolean, offerUndo = true) {
    setError(null);
    if (haveIt) setLit((r) => new Set(r).add(line.id));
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
        saved();
      } catch {
        setMarks((m) => ({ ...m, [line.id]: !haveIt }));
        setError(`${line.item.name} didn't save. Check your connection and try again.`);
      }
    });
  }

  /** Take an item back out of the cart (someone checked it off in Shop mode). */
  function uncheck(line: ListLine) {
    setError(null);
    setUnchecks((u) => new Set(u).add(line.id));
    start(async () => {
      try {
        await setChecked(line.id, false);
        saved();
      } catch {
        setUnchecks((u) => {
          const next = new Set(u);
          next.delete(line.id);
          return next;
        });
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
        saved();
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

  const tiles = (ls: ListLine[]) => (
    <ul className="grid grid-cols-3 gap-2">
      {ls.map((line) => (
        <Tile
          key={line.id}
          line={line}
          section={sectionNames.get(line.section_id ?? "")}
          price={expectedPrice(prices, line.item_id, line.store_id)}
          onTap={() => (line.checked && !line.have_it ? uncheck(line) : mark(line, !line.have_it))}
          onHold={() => setMenu(line)}
        />
      ))}
    </ul>
  );
  const sectionNames = new Map(layout.sections.map((s) => [s.id, s.name]));
  const sectionTone = (id: string) => SECTION_TONES[Math.max(0, layout.sections.findIndex((s) => s.id === id)) % SECTION_TONES.length];
  const storeTone = (id: string) => STORE_TONES[Math.max(0, layout.stores.findIndex((s) => s.id === id)) % STORE_TONES.length];

  return (
    <>
      {unsorted.length > 0 && (
        <section className="mb-6">
          <div className="mb-3 flex items-center gap-2 rounded-3xl border-2 border-dashed border-amber px-4 py-3 text-amber">
            <Icon name="alert" size={20} />
            <h2 className="font-display text-base font-extrabold uppercase">Unsorted</h2>
            <span className="ml-auto text-xs font-semibold">Hold a tile to place it</span>
          </div>
          {tiles(unsorted)}
        </section>
      )}
      {stores.map((store) => {
        const toGet = store.sections.flatMap((s) => s.lines.filter((l) => !l.have_it && !l.checked));
        const count = toGet.length;
        const estimate = estimateTotal(prices, toGet, store.isEither ? undefined : store.storeId);
        return (
          <section key={store.storeId} className="mb-7">
            <div className={`mb-3 flex items-center gap-3 rounded-[1.75rem] px-5 py-4 ${storeTone(store.storeId)}`}>
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-display text-2xl font-extrabold uppercase leading-none">{store.name}</h2>
                <p className="mt-1 text-xs font-bold uppercase tracking-wide opacity-75">
                  {count === 0 ? "All set" : `${count} to get`}
                  {count > 0 && estimate.priced > 0 && ` · about ${formatCents(estimate.cents, { round: true })}`}
                </p>
              </div>
              {!store.isEither && count > 0 && (
                <Link
                  href={`/list/shop/${store.storeId}?week=${week}`}
                  className="flex items-center gap-1.5 rounded-full bg-night px-4 py-2.5 text-sm font-bold text-ink"
                >
                  <Icon name="bag" size={18} />
                  Shop it
                </Link>
              )}
            </div>
            {store.sections.map((section) => (
              <div key={section.sectionId} className="mb-4">
                <h3
                  className={`mb-2 inline-flex rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-night ${sectionTone(section.sectionId)}`}
                >
                  {section.name}
                </h3>
                {tiles(section.lines)}
              </div>
            ))}
          </section>
        );
      })}
      {active.length === 0 && (
        <p className="rounded-3xl border-2 border-dashed border-stone-300 p-6 text-center text-stone-500">
          Nothing on the list yet. Plan a meal or add a staple.
        </p>
      )}
      {active.length > 0 && (
        <p className="mb-2 text-center text-xs text-stone-400">
          {left === 0
            ? "You have everything. Nice."
            : "Tap a tile if you already have it. Hold it to move or remove. Tiles marked In cart were checked off while shopping."}
        </p>
      )}
      {have.length > 0 && (
        <section className="mt-6">
          <button
            className="mb-3 flex items-center gap-2 rounded-full border-2 border-stone-300 px-4 py-2 text-sm font-semibold text-stone-600"
            onClick={() => setShowHave(!showHave)}
            aria-expanded={showHave}
          >
            <Icon name="check" size={16} />
            {have.length} skipped this week
            <Icon name={showHave ? "arrowUp" : "arrowDown"} size={16} />
          </button>
          {showHave && tiles(have)}
        </section>
      )}
      {menu && (
        <ItemMenu
          line={menu}
          prices={Object.entries(prices[menu.item_id] ?? {})
            .map(([storeId, p]) => ({ store: layout.stores.find((s) => s.id === storeId)?.name ?? "", ...p }))
            .filter((p) => p.store)}
          meals={menu.sources.map((id) => mealTitles[id]).filter(Boolean)}
          onClose={() => setMenu(null)}
          onMark={(haveIt) => {
            setMenu(null);
            mark(menu, haveIt);
          }}
          onMove={() => {
            setMenu(null);
            setEditing(menu);
          }}
          onRemove={(meals) => {
            setMenu(null);
            remove(menu, meals);
          }}
        />
      )}
      {editing && <LineSheet line={editing} layout={layout} onClose={() => setEditing(null)} />}
      {(undo || error) && (
        <div className="fixed inset-x-0 bottom-24 z-20 mx-auto flex max-w-xl px-4" role="status">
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

/** One item as a tile. Tap: have it (or put it back; out of the cart if it's in it). Hold: the item's options. */
function Tile({
  line,
  section,
  price,
  onTap,
  onHold,
}: {
  line: ListLine;
  section?: string;
  price: number | null;
  onTap: () => void;
  onHold: () => void;
}) {
  const press = useLongPress(onHold);
  const have = line.have_it;
  // Checked off in Shop mode, on either phone.
  const inCart = line.checked && !have;
  const guessed = !line.item.confirmed && line.item.source === "ai";
  // A label under the name ("In cart", "Last week") leaves room for one line of name next to the picture.
  const labelled = inCart || (!have && line.from_last_week);
  return (
    <li className="select-none">
      <button
        {...press}
        onClick={() => !press.wasLongPress() && onTap()}
        aria-pressed={have || inCart}
        className={`relative flex aspect-square w-full flex-col justify-between overflow-hidden rounded-[1.25rem] p-2.5 text-left transition-colors active:scale-95 ${
          have
            ? "bg-brand text-night"
            : inCart
              ? "border-2 border-brand bg-night text-stone-400"
              : line.from_last_week
              ? "border-2 border-dashed border-stone-400 bg-night"
              : "bg-surface"
        }`}
      >
        <span className="flex items-start justify-between gap-1">
          <FoodPicture name={line.item.name} section={section} size={34} dim={inCart} />
          <span className="flex h-5 items-center gap-1">
            {have ? (
              <Icon name="check" size={20} label="Have it" />
            ) : inCart ? (
              <Icon name="cart" size={20} className="text-brand" label="In cart" />
            ) : (
              <>
                {guessed && <Icon name="alert" size={16} className="text-amber" label="Guessed placement" />}
                {line.origin === "staple" && <Icon name="repeat" size={16} className="text-stone-500" label="Staple" />}
              </>
            )}
          </span>
        </span>
        <span>
          <span className={`${labelled ? "line-clamp-1" : "line-clamp-2"} text-[15px] font-bold leading-tight ${have || inCart ? "line-through decoration-2" : ""}`}>
            {line.item.name}
          </span>
          {(line.quantity_text || (price != null && !have)) && (
            <span className={`mt-0.5 block truncate text-xs ${have ? "text-night/70" : "text-stone-500"}`}>
              {[line.quantity_text, price != null && !have ? formatCents(price) : ""].filter(Boolean).join(" · ")}
            </span>
          )}
          {inCart && <span className="mt-0.5 block text-[10px] font-extrabold uppercase text-brand">In cart</span>}
          {!have && !inCart && line.from_last_week && <span className="mt-0.5 block text-[10px] font-semibold text-stone-500">LAST WEEK</span>}
        </span>
      </button>
    </li>
  );
}

function ItemMenu({
  line,
  prices,
  meals,
  onClose,
  onMark,
  onMove,
  onRemove,
}: {
  line: ListLine;
  prices: { store: string; cents: number; date: string }[];
  meals: string[];
  onClose: () => void;
  onMark: (haveIt: boolean) => void;
  onMove: () => void;
  onRemove: (meals: string[]) => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-end bg-black/70" onClick={onClose}>
      <div
        className="w-full rounded-t-[2rem] bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={line.item.name}
      >
        <h2 className="font-display text-xl font-extrabold">{line.item.name}</h2>
        {line.quantity_text && <p className="text-sm text-stone-500">{line.quantity_text}</p>}
        {meals.length > 0 && <p className="mt-2 text-sm text-stone-600">For {meals.join(", ")}</p>}
        {prices.length > 0 && (
          <p className="mt-2 text-sm text-stone-600">
            Last paid {prices.map((p) => `${formatCents(p.cents)} at ${p.store} (${formatShortDate(p.date)})`).join(", ")}
          </p>
        )}
        <div className="mt-5 grid gap-2">
          <button className="btn-primary" onClick={() => onMark(!line.have_it)}>
            <Icon name={line.have_it ? "repeat" : "check"} size={18} />
            {line.have_it ? "Put back on the list" : "Have it this week"}
          </button>
          <button className="btn-secondary" onClick={onMove}>
            <Icon name="arrowRight" size={18} />
            Change store or section
          </button>
          <button className="btn-secondary text-red-700" onClick={() => onRemove(meals)}>
            <Icon name="close" size={18} />
            Remove
          </button>
        </div>
      </div>
    </div>
  );
}

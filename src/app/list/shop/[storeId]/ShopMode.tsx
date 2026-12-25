"use client";

import Link from "next/link";
import { FoodPicture } from "@/components/FoodPicture";
import { Icon } from "@/components/Icon";
import { useCallback, useEffect, useRef, useState } from "react";
import { LineSheet, useLongPress } from "@/components/LineSheet";
import { useLiveList } from "@/components/useLiveList";
import { sectionsInOrder, type LayoutData } from "@/lib/grouping";
import type { ListLine } from "@/lib/list";
import { estimateTotal, expectedPrice, formatCents, type PriceBook } from "@/lib/prices";
import { applyPending, enqueue, linesKey, parseQueue, queueKey, settle, type Queue } from "@/lib/offline-queue";
import { fetchLines, moveToStore } from "../../actions";


// Same colors as the List tab's store banners and section chips.
const STORE_TONES = ["bg-brand text-night", "bg-coral text-night", "bg-day-tue text-white", "bg-lilac text-night"];
const SECTION_TONES = ["bg-pink", "bg-amber", "bg-lilac", "bg-coral", "bg-day-sat", "bg-brand"];

/** Full-screen shopping for one store: its items by section in walking order, then the "Either" items. */
export function ShopMode({
  storeId,
  listId,
  version,
  week,
  layout,
  initialLines,
  prices,
}: {
  storeId: string;
  listId: string;
  version: string;
  week: string;
  layout: LayoutData;
  initialLines: ListLine[];
  /** Last prices from receipts, for a rough running total of the cart. */
  prices: PriceBook;
}) {
  // The server's lines, and check-offs still waiting on this phone for a signal.
  const [serverLines, setServerLines] = useState(initialLines);
  const [queue, setQueue] = useState<Queue>([]);
  const [offline, setOffline] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const sending = useRef(false);
  // Counts saves from this phone, so a reload that started before a save can't put back the old state.
  const saves = useRef(0);
  // The other shopper's check-offs arrive here as soon as they're saved.
  const liveSaved = useLiveList(listId, version, (fresh) => {
    setServerLines(fresh);
    setOffline(false);
    try {
      localStorage.setItem(linesKey(listId), JSON.stringify(fresh));
    } catch {}
  });
  const lines = applyPending(serverLines, queue);
  const [editing, setEditing] = useState<ListLine | null>(null);
  const store = layout.stores.find((s) => s.id === storeId)!;
  const either = layout.stores.find((s) => s.is_either);
  const otherStores = layout.stores.filter((s) => !s.is_either && s.id !== storeId);
  // With one other store, "Out?" moves an item there in one tap. With more, it asks which store.
  const otherStore = otherStores.length === 1 ? otherStores[0] : undefined;

  const queueRef = useRef<Queue>([]);
  const saveQueue = useCallback(
    (update: (q: Queue) => Queue) => {
      const next = update(queueRef.current);
      queueRef.current = next;
      setQueue(next);
      try {
        localStorage.setItem(queueKey(listId), JSON.stringify(next));
      } catch {
        // Storage full or blocked: the change still shows and sends while the screen is open.
      }
    },
    [listId],
  );

  /** Send waiting check-offs. Keeps them if there's no signal. */
  const flush = useCallback(async () => {
    if (sending.current) return;
    const waiting = queueRef.current;
    if (waiting.length === 0) return;
    sending.current = true;
    let sent = false;
    try {
      const res = await fetch("/api/list/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ changes: waiting }),
      });
      if (!res.ok) throw new Error(String(res.status));
      saves.current++;
      liveSaved(); // a wait that started before this save would bring back the old lines
      setServerLines((ls) => applyPending(ls, waiting)); // the server has them now
      saveQueue((q) => settle(q, waiting));
      setOffline(false);
      sent = true;
    } catch {
      setOffline(true);
    } finally {
      sending.current = false;
    }
    // Anything tapped while that was sending goes next.
    if (sent && queueRef.current.length > 0) flushAgain.current();
  }, [saveQueue, liveSaved]);
  const flushAgain = useRef(() => {});
  flushAgain.current = () => void flush();

  const reload = useCallback(async () => {
    try {
      let before: number;
      let fresh: ListLine[];
      // If this phone saved a check-off while the lines were loading, they may be from before it: load again.
      let tries = 0;
      do {
        before = saves.current;
        fresh = await fetchLines(listId);
      } while (before !== saves.current && ++tries < 3);
      setServerLines(fresh);
      setOffline(false);
      try {
        localStorage.setItem(linesKey(listId), JSON.stringify(fresh));
      } catch {}
    } catch {
      setOffline(true);
    }
  }, [listId]);

  useEffect(() => {
    // Pick up check-offs saved before the app closed, and the last lines seen if there's no signal now.
    saveQueue(() => parseQueue(localStorage.getItem(queueKey(listId))));
    if (!navigator.onLine) {
      setOffline(true);
      try {
        const saved = JSON.parse(localStorage.getItem(linesKey(listId)) ?? "null") as ListLine[] | null;
        if (Array.isArray(saved) && saved.length) setServerLines(saved);
      } catch {}
    } else {
      try {
        localStorage.setItem(linesKey(listId), JSON.stringify(initialLines));
      } catch {}
    }
    flush();
    const back = () => {
      setOffline(false);
      flush().then(reload);
    };
    const gone = () => setOffline(true);
    window.addEventListener("online", back);
    window.addEventListener("offline", gone);
    const timer = setInterval(flush, 5000);
    return () => {
      window.removeEventListener("online", back);
      window.removeEventListener("offline", gone);
      clearInterval(timer);
    };
  }, [listId, initialLines, flush, reload, saveQueue]);

  function toggle(line: ListLine) {
    saveQueue((q) => enqueue(q, { lineId: line.id, checked: !line.checked }));
    flush(); // goes right away with a signal; otherwise it waits
  }

  async function moveToOther(line: ListLine) {
    if (!otherStore) return;
    setNotice(null);
    setServerLines((ls) => ls.map((l) => (l.id === line.id ? { ...l, store_id: otherStore.id } : l)));
    try {
      await moveToStore(line.id, otherStore.id);
      saves.current++;
      liveSaved();
    } catch {
      setServerLines((ls) => ls.map((l) => (l.id === line.id ? { ...l, store_id: line.store_id } : l)));
      setNotice(`Moving ${line.item.name} needs a signal. Try again in a moment.`);
    }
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
  const here = groups.flatMap((g) => g.sections.flatMap((s) => s.lines));
  const remaining = here.filter((l) => !l.checked).length;
  const cart = estimateTotal(prices, here.filter((l) => l.checked), store.id);
  const unsorted = visible.filter((l) => !l.store_id || !l.section_id);

  return (
    <main className="mx-auto max-w-xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-10">
      <header className={`mb-5 rounded-[2rem] p-5 ${STORE_TONES[Math.max(0, layout.stores.findIndex((x) => x.id === store.id)) % STORE_TONES.length]}`}>
        <div className="mb-6 flex items-center justify-between gap-2">
          <Link
            href={`/list?week=${week}`}
            className="flex items-center gap-1.5 rounded-full bg-night px-4 py-2.5 text-sm font-bold text-ink"
          >
            <Icon name="check" size={18} />
            Done
          </Link>
          <div className="flex flex-wrap justify-end gap-2">
            {otherStores.map((o) => (
              <Link
                key={o.id}
                href={`/list/shop/${o.id}?week=${week}`}
                className="flex items-center gap-1.5 rounded-full border-2 border-current px-4 py-2 text-sm font-bold"
              >
                {o.name}
                <Icon name="arrowRight" size={16} />
              </Link>
            ))}
          </div>
        </div>
        <p className="text-xs font-bold uppercase tracking-wide opacity-75">Shopping</p>
        <h1 className="font-display text-4xl font-extrabold uppercase leading-none">{store.name}</h1>
        <p className="mt-2 font-display text-lg font-extrabold">{remaining === 0 ? "All done here" : `${remaining} left`}</p>
        {cart.priced > 0 && (
          <p className="text-sm font-bold opacity-75">
            In the cart: about {formatCents(cart.cents)}
            {cart.unpriced > 0 && ` plus ${cart.unpriced} not priced yet`}
          </p>
        )}
      </header>

      {offline && (
        <p className="mb-4 rounded-2xl bg-stone-100 p-4 text-sm text-stone-700" role="status">
          No signal right now.{" "}
          {queue.length > 0
            ? `${queue.length} check-off${queue.length === 1 ? " is" : "s are"} saved on this phone and will sync when the signal's back.`
            : "Keep checking items off; they'll sync when the signal's back."}
        </p>
      )}
      {notice && <p className="mb-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">{notice}</p>}

      {unsorted.length > 0 && (
        <p className="mb-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">
          {unsorted.length} item{unsorted.length === 1 ? " isn't" : "s aren't"} placed yet. Open the List tab to sort them.
        </p>
      )}

      {groups.map(({ store: s, sections }) =>
        sections.length === 0 ? null : (
          <section key={s.id} className="mb-6">
            {s.is_either && <h2 className="mb-3 font-display text-xl font-extrabold uppercase">Either store</h2>}
            {sections.map(({ section, lines: sectionLines }) => (
              <div key={section.id} className="mb-4">
                <h3
                  className={`mb-2 inline-flex rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-night ${
                    SECTION_TONES[Math.max(0, layout.sections.findIndex((x) => x.id === section.id)) % SECTION_TONES.length]
                  }`}
                >
                  {section.name}
                </h3>
                <ul className="grid gap-2">
                  {sectionLines.map((line) => (
                    <ShopRow
                      key={line.id}
                      line={line}
                      section={section.name}
                      price={expectedPrice(prices, line.item_id, store.id)}
                      otherStoreName={otherStore?.name ?? (otherStores.length > 1 ? "another store" : undefined)}
                      onToggle={() => toggle(line)}
                      onMove={() => (otherStore ? moveToOther(line) : setEditing(line))}
                      onEdit={() => setEditing(line)}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ),
      )}

      <Link href={`/more/receipts/new?store=${store.id}`} className={`${remaining === 0 ? "btn-primary" : "btn-secondary"} mt-2 w-full`}>
        <Icon name="camera" size={18} />
        Snap the receipt
      </Link>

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
  section,
  price,
  otherStoreName,
  onToggle,
  onMove,
  onEdit,
}: {
  line: ListLine;
  section?: string;
  price: number | null;
  otherStoreName?: string;
  onToggle: () => void;
  onMove: () => void;
  onEdit: () => void;
}) {
  const press = useLongPress(onEdit);
  return (
    <li className={`flex select-none items-center rounded-2xl ${line.checked ? "bg-night border-2 border-stone-200" : "bg-surface"}`}>
      <button
        className="flex min-h-16 flex-1 items-center gap-3 px-4 py-3 text-left"
        {...press}
        onClick={() => !press.wasLongPress() && onToggle()}
        aria-pressed={line.checked}
      >
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 ${
            line.checked ? "border-brand bg-brand text-night" : "border-stone-400"
          }`}
          aria-hidden
        >
          {line.checked && <Icon name="check" size={22} />}
        </span>
        <FoodPicture name={line.item.name} section={section} size={40} dim={line.checked} />
        <span className={`text-lg font-bold leading-tight ${line.checked ? "font-normal text-stone-400 line-through" : ""}`}>
          {line.item.name}
          {line.quantity_text && <span className="text-stone-500">, {line.quantity_text}</span>}
          {price != null && <span className="block text-sm font-normal text-stone-500">about {formatCents(price)}</span>}
        </span>
      </button>
      {otherStoreName && !line.checked && (
        <button
          className="mr-2 rounded-full border-2 border-stone-300 px-3 py-2 text-xs font-semibold text-stone-500"
          onClick={onMove}
          aria-label={`Move to ${otherStoreName}`}
        >
          <span className="flex items-center gap-1">Out? <Icon name="arrowRight" size={14} /> {otherStoreName}</span>
        </button>
      )}
    </li>
  );
}

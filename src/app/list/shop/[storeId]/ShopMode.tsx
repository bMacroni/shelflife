"use client";

import Link from "next/link";
import { Icon } from "@/components/Icon";
import { useCallback, useEffect, useRef, useState } from "react";
import { LineSheet, useLongPress } from "@/components/LineSheet";
import { LiveRefresh } from "@/components/LiveRefresh";
import { sectionsInOrder, type LayoutData } from "@/lib/grouping";
import type { ListLine } from "@/lib/list";
import { applyPending, enqueue, linesKey, parseQueue, queueKey, settle, type Queue } from "@/lib/offline-queue";
import { fetchLines, moveToStore } from "../../actions";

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
  // The server's lines, and check-offs still waiting on this phone for a signal.
  const [serverLines, setServerLines] = useState(initialLines);
  const [queue, setQueue] = useState<Queue>([]);
  const [offline, setOffline] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const sending = useRef(false);
  const lines = applyPending(serverLines, queue);
  const [editing, setEditing] = useState<ListLine | null>(null);
  const store = layout.stores.find((s) => s.id === storeId)!;
  const either = layout.stores.find((s) => s.is_either);
  const otherStore = layout.stores.find((s) => !s.is_either && s.id !== storeId);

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
  }, [saveQueue]);
  const flushAgain = useRef(() => {});
  flushAgain.current = () => void flush();

  const reload = useCallback(async () => {
    try {
      const fresh = await fetchLines(listId);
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

      {offline && (
        <p className="mb-4 rounded-xl bg-stone-100 p-3 text-sm text-stone-700" role="status">
          No signal right now.{" "}
          {queue.length > 0
            ? `${queue.length} check-off${queue.length === 1 ? " is" : "s are"} saved on this phone and will sync when the signal's back.`
            : "Keep checking items off; they'll sync when the signal's back."}
        </p>
      )}
      {notice && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{notice}</p>}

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
            line.checked ? "border-brand bg-brand text-night" : "border-stone-400"
          }`}
          aria-hidden
        >
          {line.checked && <Icon name="check" size={22} />}
        </span>
        <span className={`text-lg ${line.checked ? "text-stone-400 line-through" : ""}`}>
          {line.item.name}
          {line.quantity_text && <span className="text-stone-500">, {line.quantity_text}</span>}
        </span>
      </button>
      {otherStoreName && !line.checked && (
        <button className="px-3 py-3 text-xs text-stone-500" onClick={onMove} aria-label={`Move to ${otherStoreName}`}>
          <span className="flex items-center gap-1">Out? <Icon name="arrowRight" size={14} /> {otherStoreName}</span>
        </button>
      )}
    </li>
  );
}

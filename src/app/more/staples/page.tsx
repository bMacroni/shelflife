import { Page } from "@/components/TabBar";
import { loadLayout, requireHousehold } from "@/lib/household";
import { ensureList } from "@/lib/list";
import { listStaples, skippedItemIds } from "@/lib/staples";
import { formatAmount } from "@/lib/units";
import { listWeekFor, todayIn } from "@/lib/week";
import { addStaple, removeStaple, skipThisWeek, toggleStaple } from "./actions";

export default async function StaplesPage() {
  const { household } = await requireHousehold();
  const list = await ensureList(household.id, listWeekFor(todayIn(household.time_zone)));
  const [staples, layout, skipped] = await Promise.all([
    listStaples(household.id),
    loadLayout(household.id),
    skippedItemIds(list.id),
  ]);
  const storeName = new Map(layout.stores.map((s) => [s.id, s.name]));
  const sectionName = new Map(layout.sections.map((s) => [s.id, s.name]));

  return (
    <Page title="Staples">
      <form action={addStaple} className="card mb-6 space-y-3 p-4">
        <input name="text" required placeholder="1 gallon milk, eggs, bananas…" className="input" />
        <div className="grid grid-cols-2 gap-2">
          <select name="store_id" className="input" defaultValue="">
            <option value="">Store: let the app pick</option>
            {layout.stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select name="section_id" className="input" defaultValue="">
            <option value="">Section: let the app pick</option>
            {layout.sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <button className="btn-primary w-full">Add staple</button>
      </form>

      {staples.length === 0 ? (
        <p className="text-stone-500">No staples yet. Add the things you buy every week.</p>
      ) : (
        <ul className="card divide-y divide-stone-100">
          {staples.map((s) => {
            const amount = formatAmount({ quantity: s.quantity === null ? null : Number(s.quantity), unit: s.unit });
            const isSkipped = skipped.has(s.item_id);
            return (
              <li key={s.id} className="p-4">
                <p className={`font-medium ${s.active ? "" : "text-stone-400"}`}>
                  {s.item.name}
                  {amount && <span className="font-normal text-stone-500">, {amount}</span>}
                  {!s.active && <span className="ml-2 text-xs">paused</span>}
                  {s.active && isSkipped && <span className="ml-2 text-xs text-amber-700">skipped this week</span>}
                </p>
                <p className="text-sm text-stone-500">
                  {s.item.store_id ? storeName.get(s.item.store_id) : "Unsorted"}
                  {s.item.section_id ? ` · ${sectionName.get(s.item.section_id)}` : ""}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {s.active && (
                    <form action={skipThisWeek}>
                      <input type="hidden" name="item_id" value={s.item_id} />
                      <input type="hidden" name="skipped" value={String(isSkipped)} />
                      <button className="btn-secondary text-sm">{isSkipped ? "Undo skip" : "Skip this week"}</button>
                    </form>
                  )}
                  <form action={toggleStaple}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="active" value={String(s.active)} />
                    <button className="btn-secondary text-sm">{s.active ? "Pause" : "Turn back on"}</button>
                  </form>
                  <form action={removeStaple}>
                    <input type="hidden" name="id" value={s.id} />
                    <button className="btn-secondary text-sm text-red-700">Remove</button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}

import { FoodPicture } from "@/components/FoodPicture";
import { Page } from "@/components/TabBar";
import { loadLayout, requireHousehold } from "@/lib/household";
import { displayName, normalizeName } from "@/lib/normalize";
import { listSupplies, type SupplyRow } from "@/lib/supplies";
import { describePace, STARTER_SUPPLIES } from "@/lib/supply-pace";
import { listWeekFor, todayIn } from "@/lib/week";
import { addSupply, removeSupply, runningLow } from "./actions";

function ListState({ s }: { s: SupplyRow }) {
  if (s.line?.checked) return <span className="text-sm font-semibold text-brand">In the cart this week</span>;
  if (s.line && !s.line.have_it) return <span className="text-sm font-semibold text-brand">On this week&apos;s list</span>;
  return (
    <form action={runningLow}>
      <input type="hidden" name="item_id" value={s.item.id} />
      <button className={s.suggest ? "btn-primary text-sm" : "btn-secondary text-sm"}>Running low</button>
    </form>
  );
}

export default async function SuppliesPage() {
  const { household } = await requireHousehold();
  const listWeek = listWeekFor(todayIn(household.time_zone));
  const [supplies, layout] = await Promise.all([listSupplies(household.id, listWeek), loadLayout(household.id)]);
  const sectionName = new Map(layout.sections.map((s) => [s.id, s.name]));
  const tracked = new Set(supplies.map((s) => s.item.normalized_name));
  const starters = STARTER_SUPPLIES.filter((name) => !tracked.has(normalizeName(name)));

  return (
    <Page title="Household" tone="lilac">
      <p className="mb-4 text-stone-500">
        Diapers, wipes, dish soap and the rest. Tap Running low when one gets low and it goes on this week&apos;s list.
        After a couple of buys, Shelf Life learns how long each lasts and suggests it on the List tab when it&apos;s probably due.
      </p>

      <form action={addSupply} className="mb-3 flex gap-2">
        <input name="text" required placeholder="Add a household item" aria-label="Add a household item" className="input" />
        <button className="btn-primary shrink-0">Add</button>
      </form>
      {starters.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {starters.map((name) => (
            <form key={name} action={addSupply}>
              <input type="hidden" name="text" value={name} />
              <button className="rounded-full border-2 border-stone-300 px-4 py-2 text-sm font-medium active:bg-stone-100">
                + {displayName(normalizeName(name))}
              </button>
            </form>
          ))}
        </div>
      )}

      {supplies.length === 0 ? (
        <p className="text-stone-500">Nothing here yet. Tap one of the items above, or add your own.</p>
      ) : (
        <ul className="card divide-y divide-stone-100">
          {supplies.map((s) => (
            <li key={s.item.id} className="flex items-start gap-3 p-4">
              <FoodPicture name={s.item.name} section={s.item.section_id ? sectionName.get(s.item.section_id) : null} />
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {s.item.name}
                  {s.suggest && <span className="ml-2 text-xs font-semibold text-amber-700">probably due</span>}
                </p>
                <p className="text-sm text-stone-500">{describePace(s.pace)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <ListState s={s} />
                  <form action={removeSupply}>
                    <input type="hidden" name="item_id" value={s.item.id} />
                    <button className="px-2 py-2 text-sm text-stone-500 underline">Stop tracking</button>
                  </form>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

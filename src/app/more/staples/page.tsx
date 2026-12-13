import { Page } from "@/components/TabBar";
import { loadLayout, requireHousehold } from "@/lib/household";
import { ensureList } from "@/lib/list";
import { listStaples, skippedItemIds } from "@/lib/staples";
import { SubmitOnChange } from "@/components/SubmitOnChange";
import { stapleDueThisWeek } from "@/lib/list-builder";
import { currentFrequency, describePause, describeSchedule, isPausedUntilDate } from "@/lib/staple-schedule";
import { formatAmount } from "@/lib/units";
import { addDays, listWeekFor, todayIn } from "@/lib/week";
import { addStaple, changeFrequency, pauseUntil, removeStaple, skipThisWeek, toggleStaple } from "./actions";

function FrequencyOptions() {
  return (
    <>
      <option value="weekly">Every week</option>
      <option value="biweekly-this">Every other week, starting this week</option>
      <option value="biweekly-next">Every other week, starting next week</option>
    </>
  );
}

export default async function StaplesPage() {
  const { household } = await requireHousehold();
  const today = todayIn(household.time_zone);
  const listWeek = listWeekFor(today);
  const list = await ensureList(household.id, listWeek);
  const [staples, layout, skipped] = await Promise.all([
    listStaples(household.id),
    loadLayout(household.id),
    skippedItemIds(list.id),
  ]);
  const storeName = new Map(layout.stores.map((s) => [s.id, s.name]));
  const sectionName = new Map(layout.sections.map((s) => [s.id, s.name]));

  return (
    <Page title="Staples" tone="lilac">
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
        <select name="often" className="input" defaultValue="weekly" aria-label="How often">
          <FrequencyOptions />
        </select>
        <button className="btn-primary w-full">Add staple</button>
      </form>

      {staples.length === 0 ? (
        <p className="text-stone-500">No staples yet. Add the things you buy every week.</p>
      ) : (
        <ul className="card divide-y divide-stone-100">
          {staples.map((s) => {
            const amount = formatAmount({ quantity: s.quantity === null ? null : Number(s.quantity), unit: s.unit });
            const due = stapleDueThisWeek(s, listWeek);
            const isSkipped = due && skipped.has(s.item_id);
            const datePaused = isPausedUntilDate(s, listWeek);
            const paused = !s.active || datePaused;
            const pauseNote = describePause(s, listWeek);
            return (
              <li key={s.id} className="p-4">
                <p className={`font-medium ${paused ? "text-stone-400" : ""}`}>
                  {s.item.name}
                  {amount && <span className="font-normal text-stone-500">, {amount}</span>}
                  {!s.active && <span className="ml-2 text-xs">paused</span>}
                  {s.active && isSkipped && <span className="ml-2 text-xs text-amber-700">skipped this week</span>}
                </p>
                {pauseNote && <p className="text-sm text-amber-700">{pauseNote}</p>}
                {s.active && !datePaused && s.every_n_weeks > 1 && (
                  <p className="text-sm text-stone-600">{describeSchedule(s, listWeek)}</p>
                )}
                <p className="text-sm text-stone-500">
                  {s.item.store_id ? storeName.get(s.item.store_id) : "Unsorted"}
                  {s.item.section_id ? ` · ${sectionName.get(s.item.section_id)}` : ""}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {s.active && due && (
                    <form action={skipThisWeek}>
                      <input type="hidden" name="item_id" value={s.item_id} />
                      <input type="hidden" name="skipped" value={String(isSkipped)} />
                      <button className="btn-secondary text-sm">{isSkipped ? "Undo skip" : "Skip this week"}</button>
                    </form>
                  )}
                  <form action={toggleStaple}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="active" value={String(!paused)} />
                    <button className="btn-secondary text-sm">{paused ? "Turn back on" : "Pause"}</button>
                  </form>
                </div>
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer py-1 text-stone-600">More options</summary>
                  <div className="mt-2 space-y-3">
                    <form action={changeFrequency}>
                      <input type="hidden" name="id" value={s.id} />
                      <input type="hidden" name="start_week" value={s.start_week} />
                      <label className="mb-1 block text-stone-600" htmlFor={`often-${s.id}`}>
                        How often
                      </label>
                      <SubmitOnChange
                        id={`often-${s.id}`}
                        name="often"
                        className="input"
                        defaultValue={currentFrequency(s, listWeek)}
                      >
                        <FrequencyOptions />
                      </SubmitOnChange>
                    </form>
                    <form action={pauseUntil}>
                      <input type="hidden" name="id" value={s.id} />
                      <label className="mb-1 block text-stone-600" htmlFor={`until-${s.id}`}>
                        Pause until a date, for example during a trip
                      </label>
                      <div className="flex gap-2">
                        <input
                          id={`until-${s.id}`}
                          type="date"
                          name="until"
                          required
                          min={today}
                          defaultValue={datePaused && s.paused_until ? s.paused_until : addDays(today, 7)}
                          className="input"
                        />
                        <button className="btn-secondary text-sm">Pause</button>
                      </div>
                    </form>
                    <form action={removeStaple}>
                      <input type="hidden" name="id" value={s.id} />
                      <button className="btn-secondary text-sm text-red-700">Remove staple</button>
                    </form>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}

import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Page } from "@/components/TabBar";
import { requireHousehold } from "@/lib/household";
import { loadWeekMeals } from "@/lib/list";
import { listTemplates, loadPreview, weekTemplateName } from "@/lib/templates";
import { DAY_NAMES, dayOfWeek, formatWeekRange, isValidDate, todayIn, weekStart } from "@/lib/week";
import { loadTemplateForm, saveWeekTemplateForm } from "../actions";

const short = (days: number[]) => days.map((d) => DAY_NAMES[d].slice(0, 3)).join(" ");

/** Load a template into one week, or save the week as a new template. */
export default async function WeekTemplatesPage({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  const { start: rawStart } = await searchParams;
  const { household } = await requireHousehold();
  const start = isValidDate(rawStart) ? weekStart(rawStart) : weekStart(todayIn(household.time_zone));
  const [templates, meals] = await Promise.all([listTemplates(household.id), loadWeekMeals(household.id, start)]);
  const plannedDays = [...new Set(meals.map((m) => dayOfWeek(m.date)))];

  return (
    <Page
      title="Templates"
      action={
        <Link href={`/week?start=${start}`} className="text-brand">
          Back
        </Link>
      }
    >
      <p className="mb-4 font-display text-lg font-extrabold uppercase">{formatWeekRange(start)}</p>

      <section className="mb-8">
        <h2 className="mb-2 font-display text-lg font-extrabold uppercase">Load a template</h2>
        {templates.length === 0 ? (
          <p className="rounded-2xl border-2 border-dashed border-stone-300 p-4 text-stone-500">
            No templates yet. Save this week below, or{" "}
            <Link href="/more/templates" className="text-brand underline">
              build one in More
            </Link>
            .
          </p>
        ) : (
          <ul className="space-y-3">
            {templates.map((t) => {
              const days = t.days;
              // One entry per meal, so the counts match what loading puts in.
              const preview = loadPreview(t.mealDays, plannedDays);
              return (
                <li key={t.id} className="card p-4">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{t.name}</p>
                      <p className="text-sm text-stone-500">
                        {t.meals === 0 ? "Empty" : `${t.meals} meal${t.meals === 1 ? "" : "s"} · ${short(days)}`}
                      </p>
                    </div>
                    <Link href={`/more/templates/${t.id}`} className="shrink-0 text-sm text-brand underline">
                      Edit
                    </Link>
                  </div>
                  {t.meals > 0 && (
                    <>
                      <form action={loadTemplateForm}>
                        <input type="hidden" name="start" value={start} />
                        <input type="hidden" name="template_id" value={t.id} />
                        <input type="hidden" name="mode" value="fill" />
                        <button className="btn-primary w-full" disabled={preview.fill === 0}>
                          <Icon name="copy" size={18} />
                          {preview.fill === 0
                            ? "No empty days for it to fill"
                            : plannedDays.length === 0
                              ? `Load it (${preview.fill} meal${preview.fill === 1 ? "" : "s"})`
                              : `Fill empty days (${preview.fill} meal${preview.fill === 1 ? "" : "s"})`}
                        </button>
                      </form>
                      {plannedDays.length > 0 && (
                        <details className="mt-3">
                          <summary className="min-h-10 cursor-pointer py-2 text-sm font-semibold">Replace the whole week instead</summary>
                          <p className="mb-2 text-sm text-stone-500">
                            Clears what&apos;s planned on {short(preview.clears)}, then puts in all {preview.replace} meal
                            {preview.replace === 1 ? "" : "s"} from {t.name}.
                          </p>
                          <form action={loadTemplateForm}>
                            <input type="hidden" name="start" value={start} />
                            <input type="hidden" name="template_id" value={t.id} />
                            <input type="hidden" name="mode" value="replace" />
                            <button className="btn-secondary w-full text-red-700">Replace this week</button>
                          </form>
                        </details>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {meals.length > 0 && (
        <section>
          <h2 className="mb-1 font-display text-lg font-extrabold uppercase">Save this week</h2>
          <p className="mb-2 text-sm text-stone-500">
            Keeps all {meals.length} meal{meals.length === 1 ? "" : "s"} as a new template you can load into any week.
          </p>
          <form action={saveWeekTemplateForm} className="flex gap-2">
            <input type="hidden" name="start" value={start} />
            <input name="name" maxLength={60} placeholder={weekTemplateName(start)} className="input" />
            <button className="btn-secondary">Save</button>
          </form>
        </section>
      )}
    </Page>
  );
}

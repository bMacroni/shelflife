import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Page } from "@/components/TabBar";
import { DAY_TONES } from "@/lib/day-tones";
import { requireHousehold } from "@/lib/household";
import { getTemplate, loadTemplateMeals, type TemplateMeal } from "@/lib/templates";
import { DAY_NAMES } from "@/lib/week";
import { deleteTemplateForm, moveTemplateMealForm, removeTemplateMealForm, renameTemplateForm } from "../actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The template builder: seven days, Sunday first, each with its meals and an Add button. */
export default async function TemplateBuilder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { household } = await requireHousehold();
  const [template, meals] = await Promise.all([getTemplate(household.id, id), loadTemplateMeals(household.id, id)]);
  if (!template) notFound();

  return (
    <Page
      title={template.name}
      tone="lilac"
      action={
        <Link href="/more/templates" className="text-brand">
          Done
        </Link>
      }
    >
      <form action={renameTemplateForm} className="mb-5 flex gap-2">
        <input type="hidden" name="template_id" value={template.id} />
        <input name="name" defaultValue={template.name} maxLength={60} aria-label="Template name" className="input" />
        <button className="btn-secondary">Rename</button>
      </form>

      <ul className="space-y-1.5">
        {DAY_NAMES.map((name, day) => {
          const dayMeals = meals.filter((m) => m.day === day);
          const planned = dayMeals.length > 0;
          return (
            <li
              key={name}
              id={`day-${day}`}
              className={`scroll-mt-4 rounded-[1.75rem] px-4 py-3 ${
                planned ? DAY_TONES[day] : "border-2 border-dashed border-stone-300 text-ink"
              }`}
            >
              <p className="font-display text-[15px] font-extrabold tracking-[0.15em]">{name.toUpperCase()}</p>
              {planned && (
                <ul className="mt-1 space-y-1">
                  {dayMeals.map((m) => (
                    <TemplateMealRow key={m.id} meal={m} templateId={template.id} />
                  ))}
                </ul>
              )}
              <Link
                href={`/more/templates/${template.id}/${day}`}
                className={`mt-1 inline-flex h-10 items-center gap-1 rounded-full px-3.5 text-sm font-bold ${
                  planned ? "bg-black/15" : ""
                }`}
                aria-label={`Add a recipe or item to ${name}`}
              >
                <Icon name="plus" size={16} />
                {planned ? "Add" : "Plan dinner"}
              </Link>
            </li>
          );
        })}
      </ul>

      <Link href="/week" className="btn-primary mt-6 w-full">
        <Icon name="calendar" size={18} />
        Go to the week to load it
      </Link>

      <details className="mt-6">
        <summary className="min-h-10 cursor-pointer py-2 text-sm text-red-400">Delete this template</summary>
        <p className="mb-2 text-sm text-stone-500">Weeks you already loaded it into keep their meals.</p>
        <form action={deleteTemplateForm}>
          <input type="hidden" name="template_id" value={template.id} />
          <button className="btn-secondary w-full text-red-700">Delete {template.name}</button>
        </form>
      </details>
    </Page>
  );
}

/** One meal in the template, with Remove and Move to another day. */
function TemplateMealRow({ meal, templateId }: { meal: TemplateMeal; templateId: string }) {
  const title = meal.title ?? meal.free_text ?? "";
  return (
    <li>
      <details>
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2">
          <span className="font-display text-[17px] font-extrabold leading-tight">{title}</span>
          <span className="shrink-0 text-xs font-bold tracking-wider opacity-70">EDIT</span>
        </summary>
        <div className="mb-2 rounded-2xl bg-black/15 p-3">
          <form action={removeTemplateMealForm} className="mb-2">
            <input type="hidden" name="template_id" value={templateId} />
            <input type="hidden" name="meal_id" value={meal.id} />
            <button className="text-sm font-bold underline" aria-label={`Remove ${title} from this template`}>
              Remove
            </button>
          </form>
          <p className="mb-1 text-xs font-bold tracking-wider opacity-80">MOVE TO</p>
          <form action={moveTemplateMealForm} className="grid grid-cols-4 gap-1.5">
            <input type="hidden" name="template_id" value={templateId} />
            <input type="hidden" name="meal_id" value={meal.id} />
            {DAY_NAMES.map((n, d) =>
              d === meal.day ? null : (
                <button key={n} name="to" value={d} className="h-10 rounded-full bg-black/20 text-sm font-bold">
                  {n.slice(0, 3)}
                </button>
              ),
            )}
          </form>
        </div>
      </details>
    </li>
  );
}

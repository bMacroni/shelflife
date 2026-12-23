import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Page } from "@/components/TabBar";
import { query } from "@/lib/db";
import { requireHousehold } from "@/lib/household";
import { getTemplate, isTemplateDay } from "@/lib/templates";
import { DAY_NAMES } from "@/lib/week";
import { addTemplateRecipe, addTemplateText } from "../../actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Pick a saved recipe, or type a meal, for one day of a template. */
export default async function TemplateDayPicker({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; day: string }>;
  searchParams: Promise<{ q?: string; group?: string }>;
}) {
  const { id, day: rawDay } = await params;
  const { q, group } = await searchParams;
  const day = isTemplateDay(rawDay);
  if (!UUID.test(id) || day === null) notFound();
  const filter = group === "zero" || group === "kids" ? group : null;
  const zeroOnly = filter === "zero";
  const kidsOnly = filter === "kids";
  const { household } = await requireHousehold();
  const [template, recipes] = await Promise.all([
    getTemplate(household.id, id),
    query<{ id: string; title: string; favorite: boolean; zero_effort: boolean; kids_choice: boolean }>(
      `select id, title, favorite, zero_effort, kids_choice from recipe
       where household_id = $1 and ($2::text is null or title ilike '%' || $2 || '%')
         and (not $3 or zero_effort) and (not $4 or kids_choice)
       order by favorite desc, created_at desc limit $5`,
      [household.id, q?.trim() || null, zeroOnly, kidsOnly, filter || q ? 200 : 60],
    ),
  ]);
  if (!template) notFound();
  const base = `/more/templates/${id}/${day}`;
  const withQ = (extra: string) => {
    const parts = [extra, q ? `q=${encodeURIComponent(q)}` : ""].filter(Boolean);
    return parts.length ? `${base}?${parts.join("&")}` : base;
  };
  const chip = (on: boolean, tone: string) =>
    `btn whitespace-nowrap px-4 text-sm ${on ? `${tone} text-night` : "border-2 border-stone-300 bg-surface text-ink"}`;

  return (
    <Page
      title={DAY_NAMES[day]}
      tone="lilac"
      action={
        <Link href={`/more/templates/${id}#day-${day}`} className="text-brand">
          Back
        </Link>
      }
    >
      <p className="mb-4 text-sm text-stone-500">Adding to {template.name}.</p>

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">Pick a saved recipe</h2>
        <div className="mb-2 flex gap-2 overflow-x-auto" role="group" aria-label="Which recipes">
          <Link href={withQ("")} aria-current={!filter ? "true" : undefined} className={chip(!filter, "bg-brand")}>
            All
          </Link>
          <Link href={withQ("group=zero")} aria-current={zeroOnly ? "true" : undefined} className={chip(zeroOnly, "bg-amber")}>
            <Icon name="bolt" size={16} filled={zeroOnly} />
            Zero Effort
          </Link>
          <Link href={withQ("group=kids")} aria-current={kidsOnly ? "true" : undefined} className={chip(kidsOnly, "bg-pink")}>
            <Icon name="heart" size={16} filled={kidsOnly} />
            Kid&apos;s Choice
          </Link>
        </div>
        <form className="mb-2">
          {filter && <input type="hidden" name="group" value={filter} />}
          <input name="q" defaultValue={q} placeholder="Search recipes" className="input" />
        </form>
        {recipes.length === 0 ? (
          <p className="text-stone-500">
            {q ? "No recipes match." : "No recipes here yet. Save recipes from the Recipes tab first."}
          </p>
        ) : (
          <ul className="card divide-y divide-stone-100">
            {recipes.map((r) => (
              <li key={r.id}>
                <form action={addTemplateRecipe}>
                  <input type="hidden" name="template_id" value={id} />
                  <input type="hidden" name="day" value={day} />
                  <input type="hidden" name="recipe_id" value={r.id} />
                  <button className="flex min-h-12 w-full items-center gap-2 px-4 py-3 text-left">
                    {r.favorite && <Icon name="star" size={16} filled label="Favorite" className="text-brand" />}
                    {r.zero_effort && <Icon name="bolt" size={16} filled label="Zero Effort" className="text-amber" />}
                    {r.kids_choice && <Icon name="heart" size={16} filled label="Kid's Choice" className="text-pink" />}
                    {r.title}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Or type a meal or item</h2>
        <form action={addTemplateText} className="flex gap-2">
          <input type="hidden" name="template_id" value={id} />
          <input type="hidden" name="day" value={day} />
          <input name="free_text" required placeholder="Leftovers, Pizza night…" className="input" />
          <button className="btn-secondary">Add</button>
        </form>
      </section>
    </Page>
  );
}

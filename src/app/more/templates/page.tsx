import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Page } from "@/components/TabBar";
import { requireHousehold } from "@/lib/household";
import { listTemplates } from "@/lib/templates";
import { DAY_NAMES } from "@/lib/week";
import { newTemplate } from "./actions";

export default async function TemplatesPage() {
  const { household } = await requireHousehold();
  const templates = await listTemplates(household.id);

  return (
    <Page
      title="Templates"
      tone="lilac"
      action={
        <Link href="/more" className="text-brand">
          Done
        </Link>
      }
    >
      <p className="mb-4 text-sm text-stone-500">
        A week of dinners you can drop into any week. Load one from the Week tab.
      </p>

      {templates.length === 0 ? (
        <p className="mb-6 rounded-2xl border-2 border-dashed border-stone-300 p-4 text-stone-500">
          No templates yet. Start one below, or plan a week and tap Templates on the Week tab to save it.
        </p>
      ) : (
        <ul className="card mb-6 divide-y divide-stone-100">
          {templates.map((t) => (
            <li key={t.id}>
              <Link href={`/more/templates/${t.id}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3">
                <span>
                  <span className="block font-medium">{t.name}</span>
                  <span className="block text-sm text-stone-500">
                    {t.meals === 0
                      ? "Empty"
                      : `${t.meals} meal${t.meals === 1 ? "" : "s"} · ${t.days.map((d) => DAY_NAMES[d].slice(0, 3)).join(" ")}`}
                  </span>
                </span>
                <Icon name="chevronRight" size={18} />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section>
        <h2 className="mb-2 font-display text-lg font-extrabold uppercase">New template</h2>
        <form action={newTemplate} className="flex gap-2">
          <input name="name" required maxLength={60} placeholder="Busy week, Easy week…" className="input" />
          <button className="btn-primary">
            <Icon name="plus" size={18} />
            Start
          </button>
        </form>
      </section>
    </Page>
  );
}

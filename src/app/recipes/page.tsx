import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Page } from "@/components/TabBar";
import { requireHousehold } from "@/lib/household";
import { listRecipes, type RecipeGroup } from "@/lib/recipes";

// The groups shown as tabs above the recipes. "fav=1" is the older link for Favorites and still works.
const GROUPS: { key: string; group: RecipeGroup; label: string }[] = [
  { key: "", group: "all", label: "All" },
  { key: "fav", group: "favorites", label: "Favorites" },
  { key: "zero", group: "zero_effort", label: "Zero Effort" },
];

export default async function RecipesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; fav?: string; group?: string }>;
}) {
  const { q, fav, group: groupParam } = await searchParams;
  const active = GROUPS.find((g) => g.key === (groupParam ?? (fav ? "fav" : ""))) ?? GROUPS[0];
  const { household } = await requireHousehold();
  const recipes = await listRecipes(household.id, { search: q, group: active.group });
  const hrefFor = (key: string) => {
    const params = new URLSearchParams();
    if (key) params.set("group", key);
    if (q) params.set("q", q);
    const s = params.toString();
    return s ? `/recipes?${s}` : "/recipes";
  };

  return (
    <Page title="Recipes" tone="coral">
      <form action="/recipes/import" className="mb-4 flex gap-2">
        <input name="url" type="url" required placeholder="Paste a recipe link" className="input" />
        <button className="btn-primary">Import</button>
      </form>
      <div className="mb-4 grid grid-cols-2 gap-2">
        <Link href="/recipes/import?mode=paste" className="btn-secondary text-sm">
          <Icon name="copy" size={18} />
          Paste recipe text
        </Link>
        <Link href="/recipes/new" className="btn-secondary text-sm">
          <Icon name="plus" size={18} />
          Add by hand
        </Link>
      </div>
      <p className="mb-4 text-sm text-stone-500">
        Faster: on a recipe page in your browser, tap <strong>Share</strong> and pick <strong>Shelf Life</strong>.
      </p>
      <nav className="mb-3 flex gap-2 overflow-x-auto" aria-label="Recipe groups">
        {GROUPS.map((g) => {
          const on = g === active;
          const tone = g.group === "zero_effort" ? "bg-amber text-night" : "bg-brand text-night";
          return (
            <Link
              key={g.key}
              href={hrefFor(g.key)}
              aria-current={on ? "page" : undefined}
              className={`btn whitespace-nowrap px-4 text-sm ${on ? tone : "border-2 border-stone-300 bg-surface text-ink"}`}
            >
              {g.group === "favorites" && <Icon name="star" size={16} filled={on} />}
              {g.group === "zero_effort" && <Icon name="bolt" size={16} filled={on} />}
              {g.label}
            </Link>
          );
        })}
      </nav>
      {active.group === "zero_effort" && (
        <p className="mb-3 text-sm text-stone-500">Low energy dinners for the nights you have nothing left.</p>
      )}
      <form className="mb-4 flex gap-2">
        {active.key && <input type="hidden" name="group" value={active.key} />}
        <input name="q" defaultValue={q} placeholder="Search" className="input" />
        <button className="btn-secondary">Go</button>
      </form>
      {recipes.length === 0 ? (
        q ? (
          <p className="text-stone-500">No recipes match.</p>
        ) : active.group === "zero_effort" ? (
          <p className="text-stone-500">
            No Zero Effort dinners yet. Open a recipe and tap <strong>Zero Effort</strong> to keep it here, or{" "}
            <Link href="/recipes/new?group=zero" className="text-brand underline">
              add one by hand
            </Link>
            .
          </p>
        ) : active.group === "favorites" ? (
          <p className="text-stone-500">No favorites yet. Tap the star on a recipe to keep it here.</p>
        ) : (
          <p className="text-stone-500">Paste a recipe link to start.</p>
        )
      ) : (
        <ul className="grid grid-cols-2 gap-3">
          {recipes.map((r) => (
            <li key={r.id}>
              <Link href={`/recipes/${r.id}`} className="card block overflow-hidden">
                {r.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.image_url} alt="" className="aspect-[4/3] w-full object-cover" />
                ) : (
                  <div className="flex aspect-[4/3] items-center justify-center bg-coral text-night">
                    <Icon name="pot" size={40} />
                  </div>
                )}
                <p className="p-3 text-sm font-medium">
                  {r.favorite && <Icon name="star" size={14} filled label="Favorite" className="mr-1 inline align-[-2px] text-brand" />}
                  {r.zero_effort && (
                    <Icon name="bolt" size={14} filled label="Zero Effort" className="mr-1 inline align-[-2px] text-amber" />
                  )}
                  {r.title}
                  {r.needs_review && <span className="ml-1 text-amber-700">· needs ingredients</span>}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

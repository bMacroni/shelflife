import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Page } from "@/components/TabBar";
import { requireHousehold } from "@/lib/household";
import { listRecipes } from "@/lib/recipes";

export default async function RecipesPage({ searchParams }: { searchParams: Promise<{ q?: string; fav?: string }> }) {
  const { q, fav } = await searchParams;
  const { household } = await requireHousehold();
  const recipes = await listRecipes(household.id, { search: q, favoritesOnly: Boolean(fav) });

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
      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search" className="input" />
        <label className="btn-secondary gap-2 whitespace-nowrap">
          <input type="checkbox" name="fav" value="1" defaultChecked={Boolean(fav)} className="accent-brand" />
          <Icon name="star" size={18} filled label="Favorites" /> only
        </label>
        <button className="btn-secondary">Go</button>
      </form>
      {recipes.length === 0 ? (
        <p className="text-stone-500">Paste a recipe link to start.</p>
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

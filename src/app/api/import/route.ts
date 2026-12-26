// POST { url } -> a recipe preview. Nothing is saved until the person taps Save.

import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { findRecipeByUrl } from "@/lib/recipes";
import { cleanUrl } from "@/lib/fetch-page";
import { readRecipeFromLink } from "@/lib/import-recipe";

export type ImportPreview = {
  source_url: string;
  title: string;
  image_url: string | null;
  servings: number | null;
  prep_min: number | null;
  cook_min: number | null;
  ingredients: string[];
  steps: { section: string | null; text: string }[];
  import_method: "jsonld" | "microdata" | "ai" | "link_only";
  needs_review: boolean;
  message: string | null;
};

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const member = await queryOne<{ household_id: string }>("select household_id from member where user_id = $1", [user.id]);
  if (!member) return NextResponse.json({ error: "Join a household first." }, { status: 403 });

  const body = (await request.json().catch(() => ({}))) as { url?: string };
  let sourceUrl: string;
  try {
    sourceUrl = cleanUrl(String(body.url ?? ""));
  } catch {
    return NextResponse.json({ error: "That doesn't look like a link." }, { status: 400 });
  }

  // Duplicate: open the saved recipe instead of making a copy.
  const existing = await findRecipeByUrl(member.household_id, sourceUrl);
  if (existing) return NextResponse.json({ existing_recipe_id: existing });

  const hostname = new URL(sourceUrl).hostname.replace(/^www\./, "");
  const read = await readRecipeFromLink(sourceUrl);
  if (read.kind === "link_only") {
    const preview: ImportPreview = {
      source_url: sourceUrl,
      title: read.title || hostname,
      image_url: read.image_url,
      servings: null,
      prep_min: null,
      cook_min: null,
      ingredients: [],
      steps: [],
      import_method: "link_only",
      needs_review: true,
      message: `${read.reason} You can paste the recipe's text instead, or save just the link.`,
    };
    return NextResponse.json(preview);
  }

  const r = read.recipe;
  const preview: ImportPreview = {
    source_url: sourceUrl,
    title: r.title,
    image_url: read.image_url,
    servings: r.servings,
    prep_min: r.prep_min,
    cook_min: r.cook_min,
    ingredients: r.ingredients,
    steps: r.steps,
    import_method: read.method,
    needs_review: read.needs_review,
    message: read.needs_review ? "Check this one: the recipe was read by AI." : null,
  };
  return NextResponse.json(preview);
}

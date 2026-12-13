// POST { url } -> a recipe preview. Nothing is saved until the person taps Save.

import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { findRecipeByUrl } from "@/lib/recipes";
import { cleanUrl, fetchPage, FetchPageError, pageProblem } from "@/lib/fetch-page";
import {
  extractImage, extractJsonLd, extractMicrodata, extractTitle, pageText, type ExtractedRecipe,
} from "@/lib/recipe-extract";
import { aiEnabled, extractRecipeWithAI } from "@/lib/ai";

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
  const linkOnly = (title: string | null, image: string | null, message: string): ImportPreview => ({
    source_url: sourceUrl,
    title: title || hostname,
    image_url: image,
    servings: null,
    prep_min: null,
    cook_min: null,
    ingredients: [],
    steps: [],
    import_method: "link_only",
    needs_review: true,
    message,
  });

  // One line per import in Vercel's logs, so a failed import shows what the site sent back.
  const log = (status: number | null, result: string) =>
    console.log(JSON.stringify({ event: "recipe_import", host: hostname, status, result }));

  let html: string;
  let status: number;
  try {
    ({ html, status } = await fetchPage(sourceUrl));
  } catch (error) {
    const reason = error instanceof FetchPageError ? error.message : "Couldn't open that page.";
    log(null, `fetch_failed: ${reason}`);
    return NextResponse.json(linkOnly(null, null, `${reason} You can paste the recipe's text instead, or save just the link.`));
  }

  const problem = pageProblem(status, html, hostname);
  if (problem) {
    log(status, "blocked_or_error");
    return NextResponse.json(linkOnly(null, null, `${problem} You can paste the recipe's text instead, or save just the link.`));
  }

  const toPreview = (r: ExtractedRecipe, method: ImportPreview["import_method"], review: boolean): ImportPreview => ({
    source_url: sourceUrl,
    title: r.title,
    image_url: r.image_url ?? extractImage(html),
    servings: r.servings,
    prep_min: r.prep_min,
    cook_min: r.cook_min,
    ingredients: r.ingredients,
    steps: r.steps,
    import_method: method,
    needs_review: review,
    message: review ? "Check this one: the recipe was read by AI." : null,
  });

  const jsonld = extractJsonLd(html);
  if (jsonld) {
    log(status, "jsonld");
    return NextResponse.json(toPreview(jsonld, "jsonld", false));
  }

  const microdata = extractMicrodata(html);
  if (microdata) {
    log(status, "microdata");
    return NextResponse.json(toPreview(microdata, "microdata", false));
  }

  const ai = await extractRecipeWithAI(pageText(html));
  if (ai) {
    log(status, "ai");
    return NextResponse.json(toPreview(ai, "ai", true));
  }

  log(status, aiEnabled() ? "no_recipe_found" : "no_recipe_found_ai_off");

  return NextResponse.json(
    linkOnly(
      extractTitle(html),
      extractImage(html),
      "This page didn't share its recipe (it may need a sign-in). You can paste the recipe's text instead, or save just the link.",
    ),
  );
}

// Finds the most common setup problems so the app can say what's wrong
// instead of showing a blank "Application error" page.

import { query } from "./db";

export type DbProblem = { title: string; fix: string };

export async function checkDatabase(): Promise<DbProblem | null> {
  if (!process.env.DATABASE_URL) {
    return {
      title: "The app can't find its database.",
      fix: "Add an environment variable named DATABASE_URL in Vercel (Settings > Environment Variables) with your Neon connection string, then redeploy.",
    };
  }
  try {
    await query("select 1 from household limit 1");
    // A day holding several meals needs the order column and no one-meal-per-day rule.
    const [plan] = await query<{ has_position: boolean; one_per_day: boolean }>(
      `select exists (select 1 from information_schema.columns
                      where table_name = 'planned_meal' and column_name = 'position') as has_position,
              exists (select 1 from pg_constraint where conname = 'planned_meal_household_id_date_key') as one_per_day`,
    );
    if (plan && (!plan.has_position || plan.one_per_day)) {
      return {
        title: "The database needs a small update so a day can hold several meals.",
        fix: "Run db/schema.sql again in the Neon SQL Editor (it's safe to run more than once), then reload this page.",
      };
    }
    return null;
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "42P01") {
      return {
        title: "The database is connected, but its tables aren't there.",
        fix: "Run db/schema.sql in the Neon SQL Editor for the same database that DATABASE_URL points to, then reload this page.",
      };
    }
    console.error("Database check failed", err);
    return {
      title: "The app couldn't connect to its database.",
      fix: "Check that DATABASE_URL in Vercel is the full Neon connection string, then redeploy. Vercel's Logs tab shows the exact error.",
    };
  }
}

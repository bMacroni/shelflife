import { checkDatabase } from "@/lib/db-check";

export const dynamic = "force-dynamic";

/** Open /api/health to see whether the database is set up. */
export async function GET() {
  const problem = await checkDatabase();
  return Response.json(problem ? { ok: false, ...problem } : { ok: true }, { status: problem ? 503 : 200 });
}

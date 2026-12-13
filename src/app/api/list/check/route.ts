// POST { changes: [{ lineId, checked }] } -> saves check-offs that may have waited on the phone for a signal.
// A plain route (not a server action) so a check-off queued before a new deploy still goes through after it.

import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { setLineChecked } from "@/lib/list";
import { parseQueue } from "@/lib/offline-queue";

export async function POST(request: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "signed out" }, { status: 401 });
  const member = await queryOne<{ household_id: string }>("select household_id from member where user_id = $1", [user.id]);
  if (!member) return NextResponse.json({ error: "no household" }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { changes?: unknown } | null;
  const changes = parseQueue(JSON.stringify(body?.changes ?? null)).slice(0, 500);
  for (const c of changes) {
    // setLineChecked only touches lines on this household's lists.
    await setLineChecked(member.household_id, c.lineId, c.checked, user.id);
  }
  return NextResponse.json({ saved: changes.length });
}

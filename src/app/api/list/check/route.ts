// POST { changes: [{ lineId, checked }] } -> saves check-offs that may have waited on the phone for a signal.
// A plain route (not a server action) so a check-off queued before a new deploy still goes through after it.
// One query does it all, so the other phone hears about the check-off as soon as possible.

import { NextResponse, type NextRequest } from "next/server";
import { sessionTokenHash } from "@/lib/auth";
import { saveChecksForSession } from "@/lib/list";
import { parseQueue } from "@/lib/offline-queue";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  const hash = await sessionTokenHash();
  if (!hash) return NextResponse.json({ error: "signed out" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { changes?: unknown } | null;
  // The newest change per line wins, and anything that isn't a line id is dropped.
  const latest = new Map(
    parseQueue(JSON.stringify(body?.changes ?? null))
      .filter((c) => UUID.test(c.lineId))
      .map((c) => [c.lineId, c] as const),
  );
  const changes = [...latest.values()].slice(0, 500);
  if (changes.length === 0) return NextResponse.json({ saved: 0 });
  if (!(await saveChecksForSession(hash, changes))) return NextResponse.json({ error: "signed out" }, { status: 401 });
  return NextResponse.json({ saved: changes.length });
}

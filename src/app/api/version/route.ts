// GET ?scope=plan or ?scope=list&id=… -> a short version string. Phones poll this to see the other phone's changes.

import { NextResponse, type NextRequest } from "next/server";
import { currentUser, sessionTokenHash } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { getList, listVersion, listVersionForSession, planVersion, planVersionForSession } from "@/lib/list";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const scope = request.nextUrl.searchParams.get("scope");
  const id = request.nextUrl.searchParams.get("id") ?? "";

  // The Week tab checks every couple of seconds while it's open, so the usual case is one query.
  if (scope === "plan") {
    const hash = await sessionTokenHash();
    const fast = hash ? await planVersionForSession(hash) : null;
    if (fast !== null) return NextResponse.json({ version: fast }, NO_STORE);
  }

  // The list is checked every couple of seconds in the store, so the usual case is one query.
  if (scope === "list") {
    if (!UUID.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });
    const hash = await sessionTokenHash();
    const fast = hash ? await listVersionForSession(hash, id) : null;
    if (fast !== null) return NextResponse.json({ version: fast }, NO_STORE);
  }

  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "signed out" }, { status: 401 });
  const member = await queryOne<{ household_id: string }>("select household_id from member where user_id = $1", [user.id]);
  if (!member) return NextResponse.json({ error: "no household" }, { status: 403 });

  if (scope === "plan") return NextResponse.json({ version: await planVersion(member.household_id) }, NO_STORE);
  if (scope === "list") {
    const list = await getList(member.household_id, id);
    if (!list) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json({ version: await listVersion(list.id) }, NO_STORE);
  }
  return NextResponse.json({ error: "bad scope" }, { status: 400 });
}

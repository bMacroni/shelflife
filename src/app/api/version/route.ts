// GET ?scope=plan or ?scope=list&id=… -> a short version string. Phones poll this to see the other phone's changes.

import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { getList, listVersion, planVersion } from "@/lib/list";

export async function GET(request: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "signed out" }, { status: 401 });
  const member = await queryOne<{ household_id: string }>("select household_id from member where user_id = $1", [user.id]);
  if (!member) return NextResponse.json({ error: "no household" }, { status: 403 });

  const scope = request.nextUrl.searchParams.get("scope");
  if (scope === "plan") return NextResponse.json({ version: await planVersion(member.household_id) });
  if (scope === "list") {
    const list = await getList(member.household_id, request.nextUrl.searchParams.get("id") ?? "");
    if (!list) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json({ version: await listVersion(list.id) });
  }
  return NextResponse.json({ error: "bad scope" }, { status: 400 });
}

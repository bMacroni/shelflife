// GET ?id=<list id>&since=<version> -> waits until the list changes, then answers with the new lines.
// The phone keeps one of these open while the list is on screen, so the other phone's check-offs
// show up within about half a second, without the phone asking over and over.

import { NextResponse, type NextRequest } from "next/server";
import { sessionTokenHash } from "@/lib/auth";
import { listVersion, listVersionForSession, loadListLines } from "@/lib/list";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { headers: { "Cache-Control": "no-store" } };
/** How long one request waits for a change before the phone opens a new one. */
const HOLD_MS = 25_000;
/** How often the server looks for a change while it waits. */
const LOOK_EVERY_MS = 300;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") ?? "";
  const since = request.nextUrl.searchParams.get("since") ?? "";
  if (!UUID.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  // Checks the session and that the list is this household's, in the same query as the first look.
  const hash = await sessionTokenHash();
  let version = hash ? await listVersionForSession(hash, id) : null;
  if (version === null) return NextResponse.json({ error: "signed out or not found" }, { status: 401 });

  const until = Date.now() + HOLD_MS;
  while (version === since && Date.now() < until && !request.signal.aborted) {
    await sleep(LOOK_EVERY_MS);
    version = await listVersion(id);
  }
  if (version === since) return NextResponse.json({ version, lines: null }, NO_STORE);
  return NextResponse.json({ version, lines: await loadListLines(id) }, NO_STORE);
}

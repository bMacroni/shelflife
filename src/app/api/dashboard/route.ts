// GET /api/dashboard: tonight's dinner and the grocery items still left, for the life dashboard.
// Read-only. Needs "Authorization: Bearer <key>" matching SHELFLIFE_DASHBOARD_KEY. See docs/dashboard-api.md.

import { NextResponse, type NextRequest } from "next/server";
import {
  DASHBOARD_HOUSEHOLD_ENV,
  DASHBOARD_KEY_ENV,
  checkDashboardKey,
  dashboardHousehold,
  dashboardSnapshot,
} from "@/lib/dashboard";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: NextRequest) {
  const access = checkDashboardKey(request.headers.get("authorization"), process.env[DASHBOARD_KEY_ENV]);
  if (access === "unset") {
    return NextResponse.json({ error: "The dashboard API is turned off. Set SHELFLIFE_DASHBOARD_KEY to turn it on." }, { status: 503, headers: NO_STORE });
  }
  if (access === "denied") {
    return NextResponse.json({ error: "Missing or wrong key." }, { status: 401, headers: { ...NO_STORE, "WWW-Authenticate": "Bearer" } });
  }

  const household = await dashboardHousehold(process.env[DASHBOARD_HOUSEHOLD_ENV]);
  if (!household) {
    return NextResponse.json(
      { error: `No single household to read. Set ${DASHBOARD_HOUSEHOLD_ENV} to the household's id.` },
      { status: 503, headers: NO_STORE },
    );
  }
  return NextResponse.json(await dashboardSnapshot(household), { headers: NO_STORE });
}

"use server";

import { headers } from "next/headers";
import { requireHousehold } from "@/lib/household";
import { linkOrigin } from "@/lib/site";
import { makeNewHouseholdToken, newHouseholdKey } from "@/lib/new-household-invite";

/** A one-time link for someone to start their own, separate household. Lasts 7 days. */
export async function makeNewHouseholdLink(): Promise<string> {
  const { member } = await requireHousehold();
  const h = await headers();
  const origin = linkOrigin(`${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`);
  const token = makeNewHouseholdToken(member.display_name, newHouseholdKey());
  return `${origin}/setup?invite=${encodeURIComponent(token)}`;
}

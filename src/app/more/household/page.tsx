import { headers } from "next/headers";
import { Page } from "@/components/TabBar";
import { query } from "@/lib/db";
import { requireHousehold } from "@/lib/household";
import { linkOrigin } from "@/lib/site";
import { CopyLink } from "./CopyLink";
import { NewHouseholdLink } from "./NewHouseholdLink";

export default async function HouseholdPage() {
  const { household } = await requireHousehold();
  const members = await query<{ id: string; display_name: string }>(
    "select id, display_name from member where household_id = $1 order by created_at",
    [household.id],
  );
  const h = await headers();
  const origin = linkOrigin(`${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`);
  const inviteUrl = `${origin}/invite/${household.invite_code}`;

  return (
    <Page title={household.name} tone="lilac">
      <h2 className="mb-2 font-semibold">Members</h2>
      <ul className="card mb-6 divide-y divide-stone-100">
        {members.map((m) => (
          <li key={m.id} className="px-4 py-3">
            {m.display_name}
          </li>
        ))}
      </ul>
      <h2 className="mb-2 font-semibold">Invite someone</h2>
      <p className="mb-3 text-sm text-stone-600">Send this link. They sign in with their email and join your plan and list.</p>
      <CopyLink url={inviteUrl} />
      <h2 className="mb-2 mt-8 font-semibold">Start a separate household</h2>
      <p className="mb-3 text-sm text-stone-600">
        For someone who wants their own Shelf Life, like family in another home. They get their own plan, recipes and
        list, and don&apos;t see yours. The link works once and lasts 7 days.
      </p>
      <NewHouseholdLink />
    </Page>
  );
}

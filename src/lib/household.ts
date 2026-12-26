// The signed-in person's household, and setting up or joining one.

import { randomUUID } from "node:crypto";
import { cache } from "react";
import { redirect } from "next/navigation";
import { sessionTokenHash, type User } from "./auth";
import { batch, query, queryOne, transaction, type Statement } from "./db";
import { SECTIONS } from "./sections";
import type { Household, Member, Section, Store, StoreSectionOrder } from "./types";

type SessionRow = {
  user_id: string;
  email: string;
  member_id: string | null;
  display_name: string | null;
  household_id: string | null;
  name: string | null;
  time_zone: string | null;
  invite_code: string | null;
};

/**
 * The signed-in person and their household, in one trip to the database. Sends them to sign in if needed.
 * Asked once per page load, however many parts of the page call it.
 */
export const requireHousehold = cache(async (): Promise<{ user: User; member: Member; household: Household }> => {
  const hash = await sessionTokenHash();
  if (!hash) redirect("/login");
  const row = await queryOne<SessionRow>(
    `select u.id as user_id, u.email, m.id as member_id, m.display_name,
            h.id as household_id, h.name, h.time_zone, h.invite_code
     from session s
     join app_user u on u.id = s.user_id
     left join member m on m.user_id = u.id
     left join household h on h.id = m.household_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [hash],
  );
  if (!row) redirect("/login");
  if (!row.member_id || !row.household_id) redirect("/login?error=no-household");
  const user = { id: row.user_id, email: row.email };
  const member = { id: row.member_id, household_id: row.household_id, user_id: row.user_id, display_name: row.display_name ?? "" };
  const household = { id: row.household_id, name: row.name ?? "", time_zone: row.time_zone ?? "America/Chicago", invite_code: row.invite_code ?? "" };
  return { user, member, household };
});

export async function householdCount(): Promise<number> {
  const row = await queryOne<{ n: number }>("select count(*)::int as n from household");
  return row?.n ?? 0;
}

/** New household with Aldi, Trader Joe's, Either and the design's sections in each store's walking order. */
export async function createHousehold(
  userId: string,
  householdName: string,
  displayName: string,
  id: string = randomUUID(),
): Promise<string> {
  const hid = id;
  const values: unknown[] = [hid];
  const sectionRows = SECTIONS.map(([name, aldi, tj], i) => {
    values.push(name, aldi, tj);
    const n = 2 + i * 3;
    return `($${n}, $${n + 1}::smallint, $${n + 2}::smallint)`;
  }).join(", ");

  await transaction([
    { text: "insert into household (id, name) values ($1, $2)", params: [hid, householdName.trim() || "Our household"] },
    {
      text: "insert into member (household_id, user_id, display_name) values ($1, $2, $3)",
      params: [hid, userId, displayName.trim() || "Me"],
    },
    {
      text: `insert into store (household_id, name, sort, is_either) values
             ($1, 'Aldi', 1, false), ($1, 'Trader Joe''s', 2, false), ($1, 'Either', 3, true)`,
      params: [hid],
    },
    {
      text: `with v(name, aldi_pos, tj_pos) as (values ${sectionRows}),
             s as (insert into section (household_id, name) select $1, name from v returning id, name)
             insert into store_section_order (store_id, section_id, position)
             select st.id, s.id, case when st.name = 'Trader Joe''s' then v.tj_pos else v.aldi_pos end
             from s join v using (name) join store st on st.household_id = $1`,
      params: values,
    },
  ]);
  return hid;
}

export async function householdExists(id: string): Promise<boolean> {
  return Boolean(await queryOne("select 1 from household where id = $1", [id]));
}

export async function joinHousehold(userId: string, inviteCode: string, displayName: string): Promise<string> {
  const household = await queryOne<{ id: string }>("select id from household where invite_code = $1", [inviteCode]);
  if (!household) throw new Error("That invite link isn't valid.");
  const existing = await queryOne<Member>("select * from member where user_id = $1", [userId]);
  if (existing) {
    if (existing.household_id === household.id) return household.id;
    throw new Error("This account is already in another household.");
  }
  await query("insert into member (household_id, user_id, display_name) values ($1, $2, $3)", [
    household.id,
    userId,
    displayName.trim() || "Me",
  ]);
  return household.id;
}

export type Layout = { stores: Store[]; sections: Section[]; order: StoreSectionOrder[] };

/** The three queries behind a household's layout, for pages that gather their queries into one trip. */
export function layoutStatements(householdId: string): [Statement, Statement, Statement] {
  return [
    { text: "select * from store where household_id = $1 order by sort", params: [householdId] },
    { text: "select * from section where household_id = $1 order by name", params: [householdId] },
    {
      text: `select o.* from store_section_order o join store s on s.id = o.store_id where s.household_id = $1`,
      params: [householdId],
    },
  ];
}

export async function loadLayout(householdId: string): Promise<Layout> {
  const [stores, sections, order] = await batch<[Store, Section, StoreSectionOrder]>(layoutStatements(householdId));
  return { stores, sections, order };
}

/** Save a store's walking order: the household's sections, first to last. Sections left out keep their place. */
export async function saveSectionOrder(householdId: string, storeId: string, sectionIds: string[]) {
  await query(
    `insert into store_section_order (store_id, section_id, position)
     select $2::uuid, s.id, o.pos::smallint
     from unnest($3::uuid[]) with ordinality as o(id, pos)
     join section s on s.id = o.id and s.household_id = $1
     where exists (select 1 from store where id = $2::uuid and household_id = $1)
     on conflict (store_id, section_id) do update set position = excluded.position`,
    [householdId, storeId, sectionIds],
  );
}

/**
 * Add a store. It goes after the other stores (Either stays last) and starts with the
 * first store's walking order, which can be changed on the Stores page.
 * Returns the new store's id, or null if the household already has a store by that name.
 */
export async function addStore(householdId: string, name: string): Promise<string | null> {
  const taken = await queryOne<{ id: string }>("select id from store where household_id = $1 and lower(name) = lower($2)", [
    householdId,
    name,
  ]);
  if (taken) return null;
  const row = await queryOne<{ id: string }>(
    `with template as (
       select id from store where household_id = $1 and not is_either order by sort limit 1
     ),
     ins as (
       insert into store (household_id, name, sort, is_either)
       select $1, $2, coalesce(max(sort) filter (where not is_either), 0) + 1, false from store where household_id = $1
       on conflict (household_id, name) do nothing
       returning id, sort
     ),
     bump as (
       update store set sort = greatest(sort, (select sort from ins) + 1)
       where household_id = $1 and is_either and exists (select 1 from ins)
     ),
     ord as (
       insert into store_section_order (store_id, section_id, position)
       select ins.id, s.id, coalesce(o.position, 99)::smallint
       from ins
       cross join section s
       left join store_section_order o on o.section_id = s.id and o.store_id = (select id from template)
       where s.household_id = $1
     )
     select id from ins`,
    [householdId, name],
  );
  return row?.id ?? null;
}

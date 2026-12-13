// The signed-in person's household, and setting up or joining one.

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { currentUser } from "./auth";
import { query, queryOne, transaction } from "./db";
import { SECTIONS } from "./sections";
import type { Household, Member, Section, Store, StoreSectionOrder } from "./types";

/** The signed-in person and their household. Sends them to sign in if needed. */
export async function requireHousehold() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const member = await queryOne<Member>("select * from member where user_id = $1", [user.id]);
  if (!member) redirect("/login?error=no-household");
  const household = await queryOne<Household>(
    "select id, name, time_zone, invite_code from household where id = $1",
    [member.household_id],
  );
  if (!household) redirect("/login?error=no-household");
  return { user, member, household };
}

export async function householdCount(): Promise<number> {
  const row = await queryOne<{ n: number }>("select count(*)::int as n from household");
  return row?.n ?? 0;
}

/** New household with Aldi, Trader Joe's, Either and the design's sections in each store's walking order. */
export async function createHousehold(userId: string, householdName: string, displayName: string): Promise<string> {
  const hid = randomUUID();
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

export async function loadLayout(householdId: string): Promise<Layout> {
  const [stores, sections, order] = await Promise.all([
    query<Store>("select * from store where household_id = $1 order by sort", [householdId]),
    query<Section>("select * from section where household_id = $1 order by name", [householdId]),
    query<StoreSectionOrder>(
      `select o.* from store_section_order o join store s on s.id = o.store_id where s.household_id = $1`,
      [householdId],
    ),
  ]);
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

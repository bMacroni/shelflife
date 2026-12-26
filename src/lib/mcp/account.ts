// Looking up the person behind a connector token, and checking a sign-in on the connector's sign-in page.

import { queryOne } from "../db";
import { checkLogin } from "../auth";
import type { Household } from "../types";
import { passwordFingerprint } from "./oauth";
import type { McpContext } from "./tools";

type Row = {
  user_id: string;
  email: string;
  password_hash: string;
  display_name: string;
  household_id: string;
  name: string;
  time_zone: string;
  invite_code: string;
};

const SELECT = `select u.id as user_id, u.email, u.password_hash, m.display_name,
                       h.id as household_id, h.name, h.time_zone, h.invite_code
                from app_user u join member m on m.user_id = u.id join household h on h.id = m.household_id`;

function toAccount(row: Row): McpContext & { fingerprint: string } {
  const household: Household = { id: row.household_id, name: row.name, time_zone: row.time_zone, invite_code: row.invite_code };
  return {
    user: { id: row.user_id, email: row.email },
    household,
    displayName: row.display_name,
    fingerprint: passwordFingerprint(row.password_hash),
  };
}

/** The person and household for a token's user id, if they're still in a household. */
export async function accountById(userId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return null;
  const row = await queryOne<Row>(`${SELECT} where u.id = $1`, [userId]);
  return row ? toAccount(row) : null;
}

/** The person signed in to Shelf Life in this browser (its session cookie), if any. */
export async function accountBySessionHash(tokenHash: string) {
  const row = await queryOne<Row>(
    `${SELECT} join session s on s.user_id = u.id where s.token_hash = $1 and s.expires_at > now()`,
    [tokenHash],
  );
  return row ? toAccount(row) : null;
}

/** Checks an email and password, and that the person is in a household. */
export async function accountByLogin(email: string, password: string) {
  const user = await checkLogin(email, password);
  return user ? accountById(user.id) : null;
}

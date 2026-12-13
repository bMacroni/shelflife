// The one place that talks to Postgres (Neon). Everything else goes through these helpers.

import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let client: NeonQueryFunction<false, false> | null = null;

function sql() {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set. See .env.example.");
    client = neon(url);
  }
  return client;
}

/** Run a query with $1, $2… parameters and return the rows. */
export async function query<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await sql().query(text, params)) as T[];
}

export async function queryOne<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

/** Run several statements in one transaction: all succeed or none do. */
export async function transaction(statements: { text: string; params?: unknown[] }[]) {
  const db = sql();
  return db.transaction(statements.map((s) => db.query(s.text, s.params ?? [])));
}

export type Statement = { text: string; params?: unknown[] };

/**
 * Run several statements, in order, in one trip to the database, and return each one's rows.
 * Every trip to Neon costs a network round trip, so pages gather their queries with this.
 */
export async function batch<T extends unknown[]>(statements: { [K in keyof T]: Statement }): Promise<{
  [K in keyof T]: T[K][];
}> {
  return (await transaction(statements as Statement[])) as { [K in keyof T]: T[K][] };
}

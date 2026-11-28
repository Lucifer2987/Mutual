import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * Neon's HTTP driver for Neon hosts (one HTTPS fetch per query, no connection to
 * keep warm, ideal for serverless). Plain node-postgres for any other Postgres
 * (local dev / CI). Same SQL either way.
 */
export function createDb(url: string): Db {
  const isNeon = /\.neon\.tech\b|\.neon\.build\b/.test(url);
  if (isNeon) {
    return drizzleNeon(neon(url), { schema }) as unknown as Db;
  }
  const pool = new Pool({ connectionString: url, max: 10 });
  return drizzlePg(pool, { schema }) as unknown as Db;
}

// Reuse one client per server instance (survives HMR in dev via globalThis).
const g = globalThis as unknown as { __mutualDb?: Db };

export function getDb(): Db {
  if (!g.__mutualDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    g.__mutualDb = createDb(url);
  }
  return g.__mutualDb;
}

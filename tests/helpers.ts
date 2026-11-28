import { sql } from "drizzle-orm";
import { getDb, queryRows } from "@/lib/db/client";
import { runMigrations } from "@/lib/db/migrate";
import { seed } from "@/lib/seed";

export const db = () => getDb();

let migrated = false;

/** Fresh, seeded test DB before each test. */
export async function resetDb() {
  if (!migrated) {
    await runMigrations(db(), process.env.TEST_DATABASE_URL!);
    migrated = true;
  }
  await db().execute(sql`TRUNCATE matches, swipes, profiles`);
  await seed(db());
}

export async function count(table: "swipes" | "matches", where = sql`TRUE`) {
  const rows = await queryRows<{ n: number }>(db(), 
    sql`SELECT count(*)::int AS n FROM ${sql.identifier(table)} WHERE ${where}`,
  );
  return rows[0].n;
}

export async function call(
  mod: Record<string, unknown>,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
) {
  const fn = mod[method] as (req: Request, ctx: unknown) => Promise<Response>;
  const req = new Request(`http://localhost${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  const res = await fn(req, {});
  const text = await res.text();
  return { status: res.status, headers: res.headers, text, json: JSON.parse(text) };
}

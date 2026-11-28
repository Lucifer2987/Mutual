import path from "node:path";
import { migrate as migrateNeon } from "drizzle-orm/neon-http/migrator";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import type { Db } from "./client";

const migrationsFolder = path.join(process.cwd(), "drizzle");

export async function runMigrations(db: Db, url: string) {
  const isNeon = /\.neon\.tech\b|\.neon\.build\b/.test(url);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if (isNeon) await migrateNeon(db as any, { migrationsFolder });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  else await migratePg(db as any, { migrationsFolder });
}

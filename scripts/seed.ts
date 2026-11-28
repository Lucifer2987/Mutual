import "dotenv/config";
import { createDb } from "../lib/db/client";
import { runMigrations } from "../lib/db/migrate";
import { seed } from "../lib/seed";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (see .env.example)");
  const db = createDb(url);
  await runMigrations(db, url);
  const r = await seed(db);
  console.log(`Migrated + seeded: ${r.profiles} profiles, ${r.inboundSwipes} inbound swipes on "me"`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

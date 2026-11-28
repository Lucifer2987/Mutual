import { or, eq, sql } from "drizzle-orm";
import { CURRENT_USER_ID } from "../config";
import type { Db } from "../db/client";
import { matches, profiles, swipes } from "../db/schema";
import { SEED_LIKED_ME, SEED_ME, SEED_PASSED_ME, SEED_PROFILES } from "./data";

/** Idempotent: upserts profiles, inserts the inbound swipes on "me" if missing. */
export async function seed(db: Db) {
  const all = [SEED_ME, ...SEED_PROFILES];
  await db
    .insert(profiles)
    .values(all)
    .onConflictDoUpdate({
      target: profiles.id,
      set: {
        name: sql`excluded.name`,
        age: sql`excluded.age`,
        photoUrl: sql`excluded.photo_url`,
        bio: sql`excluded.bio`,
        city: sql`excluded.city`,
        interests: sql`excluded.interests`,
      },
    });

  const inbound = [
    ...SEED_LIKED_ME.map((id) => ({ swiperId: id, targetId: CURRENT_USER_ID, direction: "like" as const })),
    ...SEED_PASSED_ME.map((id) => ({ swiperId: id, targetId: CURRENT_USER_ID, direction: "pass" as const })),
  ].sort((a, b) => a.swiperId.localeCompare(b.swiperId)); // insert order != like/pass grouping

  await db.insert(swipes).values(inbound).onConflictDoNothing();
  return { profiles: all.length, inboundSwipes: inbound.length };
}

/** Wipes everything "me" did (my swipes + my matches), then reseeds. */
export async function resetMe(db: Db, me: string = CURRENT_USER_ID) {
  await db.delete(matches).where(or(eq(matches.userA, me), eq(matches.userB, me)));
  await db.delete(swipes).where(eq(swipes.swiperId, me));
  return seed(db);
}

import { sql } from "drizzle-orm";
import { CURRENT_USER_ID } from "../config";
import { queryRows, type Db } from "../db/client";
import { toIso, toPublicProfile, type PublicProfile } from "./profile";

export type MatchItem = { profile: PublicProfile; matchedAt: string };

/** Mutual matches only (a row in `matches` exists only when both sides liked). Newest first. */
export async function getMatches(db: Db, me: string = CURRENT_USER_ID): Promise<MatchItem[]> {
  const rows = await queryRows<{
    id: string;
    name: string;
    age: number;
    photo_url: string;
    bio: string;
    city: string;
    interests: string[];
    matched_at: string | Date;
  }>(db, sql`
    SELECT p.id, p.name, p.age, p.photo_url, p.bio, p.city, p.interests, m.created_at AS matched_at
    FROM matches m
    JOIN profiles p
      ON p.id = CASE WHEN m.user_a = ${me} THEN m.user_b ELSE m.user_a END
    WHERE m.user_a = ${me} OR m.user_b = ${me}
    ORDER BY m.created_at DESC, p.id
  `);
  return rows.map((r) => ({ profile: toPublicProfile(r), matchedAt: toIso(r.matched_at) }));
}

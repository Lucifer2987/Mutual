import { sql } from "drizzle-orm";
import { z } from "zod";
import { CURRENT_USER_ID } from "../config";
import { queryRows, type Db } from "../db/client";
import { ServiceError } from "./errors";
import { toIso, toPublicProfile, type PublicProfile } from "./profile";

export const swipeBodySchema = z
  .object({
    targetId: z.string().trim().min(1).max(64),
    direction: z.enum(["like", "pass"]),
  })
  .strict();

export type SwipeInput = z.infer<typeof swipeBodySchema>;

export type SwipeResult =
  | { matched: false }
  | { matched: true; match: { profile: PublicProfile; matchedAt: string } };

export function parseSwipeBody(body: unknown, me: string = CURRENT_USER_ID): SwipeInput {
  const r = swipeBodySchema.safeParse(body);
  if (!r.success) {
    throw new ServiceError(
      "bad_request",
      'Body must be { "targetId": string, "direction": "like" | "pass" }',
    );
  }
  if (r.data.targetId === me) {
    throw new ServiceError("bad_request", "You cannot swipe on yourself");
  }
  return r.data;
}

type Row = {
  id: string;
  name: string;
  age: number;
  photo_url: string;
  bio: string;
  city: string;
  interests: string[];
  effective_direction: "like" | "pass" | null;
  reciprocal_like: boolean;
  matched_at: string | Date | null;
};

/**
 * Records a swipe and (if mutual) the match in ONE atomic SQL statement, so one
 * round trip, no interactive transaction, and identical work for like and pass.
 *
 *  - Swipe insert is ON CONFLICT DO NOTHING, so the first swipe wins forever.
 *    `effective` = the swipe that is actually stored (new or pre-existing), so a
 *    repeat request returns the ORIGINAL outcome and can never flip like/pass.
 *  - Match is only inserted when the stored direction is 'like' AND the target
 *    liked me. Pair is (least, greatest) + PK + ON CONFLICT, so no duplicates.
 *  - Concurrency: if a parallel identical request committed the swipe/match while
 *    this statement waited on the conflict, our snapshot can't see that row yet.
 *    We detect that state and re-run; the re-run is a pure read in effect.
 */
export async function recordSwipe(
  db: Db,
  { targetId, direction }: SwipeInput,
  me: string = CURRENT_USER_ID,
): Promise<SwipeResult> {
  if (targetId === me) throw new ServiceError("bad_request", "You cannot swipe on yourself");

  for (let attempt = 0; attempt < 3; attempt++) {
    const rows = await queryRows<Row>(db, sql`
      WITH target AS (
        SELECT id, name, age, photo_url, bio, city, interests
        FROM profiles WHERE id = ${targetId}
      ),
      ins AS (
        INSERT INTO swipes (swiper_id, target_id, direction)
        SELECT ${me}, id, ${direction}::swipe_direction FROM target
        ON CONFLICT (swiper_id, target_id) DO NOTHING
        RETURNING direction
      ),
      effective AS (
        SELECT direction FROM ins
        UNION ALL
        SELECT direction FROM swipes WHERE swiper_id = ${me} AND target_id = ${targetId}
      ),
      reciprocal AS (
        SELECT 1 FROM swipes
        WHERE target_id = ${me} AND swiper_id = ${targetId} AND direction = 'like'
      ),
      new_match AS (
        INSERT INTO matches (user_a, user_b)
        SELECT least(${me}::text, ${targetId}::text), greatest(${me}::text, ${targetId}::text)
        WHERE EXISTS (SELECT 1 FROM effective WHERE direction = 'like')
          AND EXISTS (SELECT 1 FROM reciprocal)
        ON CONFLICT (user_a, user_b) DO NOTHING
        RETURNING created_at
      )
      SELECT t.*,
        (SELECT direction FROM effective LIMIT 1) AS effective_direction,
        EXISTS (SELECT 1 FROM reciprocal) AS reciprocal_like,
        coalesce(
          (SELECT created_at FROM new_match),
          (SELECT created_at FROM matches
            WHERE user_a = least(${me}::text, ${targetId}::text)
              AND user_b = greatest(${me}::text, ${targetId}::text))
        ) AS matched_at
      FROM target t
    `);

    const row = rows[0];
    if (!row) throw new ServiceError("not_found", "Profile not found");

    const isLike = row.effective_direction === "like";
    const racing =
      row.effective_direction === null || (isLike && row.reciprocal_like && !row.matched_at);
    if (racing) continue;

    if (isLike && row.reciprocal_like && row.matched_at) {
      return {
        matched: true,
        match: { profile: toPublicProfile(row), matchedAt: toIso(row.matched_at) },
      };
    }
    // Pass, one-way like, like on someone who passed on me: all byte-identical.
    return { matched: false };
  }
  throw new ServiceError("internal", "Could not record swipe, please retry");
}

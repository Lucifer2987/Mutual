import { sql } from "drizzle-orm";
import { z } from "zod";
import {
  CURRENT_USER_ID,
  FEED_DEFAULT_LIMIT,
  FEED_MAX_EXCLUDE,
  FEED_MAX_LIMIT,
} from "../config";
import { queryRows, type Db } from "../db/client";
import { ServiceError } from "./errors";
import { toPublicProfile, type PublicProfile } from "./profile";

export const feedQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(FEED_MAX_LIMIT).default(FEED_DEFAULT_LIMIT),
  // Ids the client already holds as cards but hasn't swiped yet (prefetch de-dup).
  exclude: z
    .string()
    .optional()
    .transform((s) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : []))
    .pipe(z.array(z.string().max(64)).max(FEED_MAX_EXCLUDE)),
});

export type FeedQuery = z.infer<typeof feedQuerySchema>;

export function parseFeedQuery(params: URLSearchParams): FeedQuery {
  const r = feedQuerySchema.safeParse({
    limit: params.get("limit") ?? undefined,
    exclude: params.get("exclude") ?? undefined,
  });
  if (!r.success) {
    throw new ServiceError(
      "bad_request",
      `Invalid query: limit must be an integer 1-${FEED_MAX_LIMIT}; exclude at most ${FEED_MAX_EXCLUDE} ids`,
    );
  }
  return r.data;
}

export type FeedResult = { profiles: PublicProfile[]; hasMore: boolean };

/**
 * One query. Anti-join against MY swipes only (PK index on (swiper_id, target_id)).
 * PRIVACY: this query never reads swipes where target_id = me, and orders by random(),
 * so neither membership nor position in the feed can depend on who liked me.
 */
export async function getFeed(
  db: Db,
  { limit, exclude }: FeedQuery,
  me: string = CURRENT_USER_ID,
): Promise<FeedResult> {
  const excludeClause = exclude.length
    ? sql`AND p.id NOT IN (${sql.join(
        exclude.map((id) => sql`${id}`),
        sql`, `,
      )})`
    : sql``;

  const rows = await queryRows<{
    id: string;
    name: string;
    age: number;
    photo_url: string;
    bio: string;
    city: string;
    interests: string[];
  }>(db, sql`
    SELECT p.id, p.name, p.age, p.photo_url, p.bio, p.city, p.interests
    FROM profiles p
    WHERE p.id <> ${me}
      ${excludeClause}
      AND NOT EXISTS (
        SELECT 1 FROM swipes s
        WHERE s.swiper_id = ${me} AND s.target_id = p.id
      )
    ORDER BY random()
    LIMIT ${limit + 1}
  `);

  return {
    profiles: rows.slice(0, limit).map(toPublicProfile),
    hasMore: rows.length > limit,
  };
}

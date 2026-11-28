import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const swipeDirection = pgEnum("swipe_direction", ["like", "pass"]);

export const profiles = pgTable(
  "profiles",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    age: integer("age").notNull(),
    photoUrl: text("photo_url").notNull(),
    bio: text("bio").notNull(),
    city: text("city").notNull(),
    interests: text("interests").array().notNull().default(sql`'{}'::text[]`),
  },
  (t) => [check("profiles_age_adult", sql`${t.age} >= 18`)],
);

export const swipes = pgTable(
  "swipes",
  {
    swiperId: text("swiper_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    targetId: text("target_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    direction: swipeDirection("direction").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // One swipe per (swiper, target), ever. Swipes are final.
    // Also serves the /feed anti-join (swiper_id = me AND target_id = p.id).
    primaryKey({ columns: [t.swiperId, t.targetId] }),
    // Serves the reciprocal check "has target liked me?" as an index-only lookup.
    index("swipes_target_swiper_direction_idx").on(t.targetId, t.swiperId, t.direction),
    check("swipes_not_self", sql`${t.swiperId} <> ${t.targetId}`),
  ],
);

export const matches = pgTable(
  "matches",
  {
    userA: text("user_a")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    userB: text("user_b")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Pair stored ordered (least, greatest) + unique => a match can never be duplicated,
    // regardless of who swiped last or concurrent requests.
    primaryKey({ columns: [t.userA, t.userB] }),
    check("matches_ordered_pair", sql`${t.userA} < ${t.userB}`),
    // Lookups for "my matches" when I'm on the user_b side.
    index("matches_user_b_idx").on(t.userB),
  ],
);

export type ProfileRow = typeof profiles.$inferSelect;

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import * as swipeRoute from "@/app/api/swipe/route";
import { CURRENT_USER_ID as ME } from "@/lib/config";
import { SEED_LIKED_ME, SEED_PASSED_ME, SEED_PROFILES } from "@/lib/seed/data";
import { recordSwipe } from "@/lib/services/swipe";
import { PUBLIC_PROFILE_KEYS } from "@/lib/services/profile";
import { call, count, db, resetDb } from "./helpers";
import { queryRows } from "@/lib/db/client";
import { Client } from "pg";

const LIKED_ME = SEED_LIKED_ME[0];
const PASSED_ME = SEED_PASSED_ME[0];
const NEUTRAL = SEED_PROFILES.map((p) => p.id).find(
  (id) => !SEED_LIKED_ME.includes(id) && !SEED_PASSED_ME.includes(id),
)!;

const swipe = (targetId: string, direction: "like" | "pass") =>
  call(swipeRoute, "POST", "/api/swipe", { targetId, direction });

beforeEach(resetDb);

describe("POST /api/swipe", () => {
  it("mutual like creates exactly one match and returns the profile", async () => {
    const res = await swipe(LIKED_ME, "like");
    expect(res.status).toBe(200);
    expect(res.json.matched).toBe(true);
    expect(Object.keys(res.json).sort()).toEqual(["match", "matched"]);
    expect(Object.keys(res.json.match).sort()).toEqual(["matchedAt", "profile"]);
    expect(Object.keys(res.json.match.profile).sort()).toEqual([...PUBLIC_PROFILE_KEYS].sort());
    expect(res.json.match.profile.id).toBe(LIKED_ME);
    expect(await count("matches")).toBe(1);
  });

  it("one-way like: no match, response byte-identical to a pass", async () => {
    const like = await swipe(NEUTRAL, "like");
    const pass = await swipe(LIKED_ME, "pass"); // even passing on someone who liked me
    expect(like.status).toBe(200);
    expect(like.text).toBe('{"matched":false}');
    expect(like.text).toBe(pass.text);
    expect([...like.headers.keys()].sort()).toEqual([...pass.headers.keys()].sort());
    expect(await count("matches")).toBe(0);
  });

  it("like on a profile that passed on me: no match, identical response", async () => {
    const res = await swipe(PASSED_ME, "like");
    const control = await swipe(NEUTRAL, "pass");
    expect(res.text).toBe('{"matched":false}');
    expect(res.text).toBe(control.text);
    expect(await count("matches")).toBe(0);
  });

  it("repeat swipe is idempotent and cannot flip the direction", async () => {
    // pass -> like must not turn into a like (or a match)
    await swipe(LIKED_ME, "pass");
    const again = await swipe(LIKED_ME, "like");
    expect(again.text).toBe('{"matched":false}');
    // like -> pass keeps the original like and returns the original match
    const first = await swipe(SEED_LIKED_ME[1], "like");
    const repeat = await swipe(SEED_LIKED_ME[1], "pass");
    expect(repeat.json).toEqual(first.json);

    const rows = await queryRows<{ target_id: string; direction: string }>(db(), 
      sql`SELECT target_id, direction FROM swipes WHERE swiper_id = ${ME} ORDER BY target_id`,
    );
    expect(rows).toEqual(
      [
        { target_id: LIKED_ME, direction: "pass" },
        { target_id: SEED_LIKED_ME[1], direction: "like" },
      ].sort((a, b) => a.target_id.localeCompare(b.target_id)),
    );
    expect(await count("matches")).toBe(1);
  });

  it("concurrent duplicate swipes store a single swipe and a single match", async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, () => recordSwipe(db(), { targetId: LIKED_ME, direction: "like" })),
    );
    for (const r of results) expect(r).toEqual(results[0]);
    expect(results[0].matched).toBe(true);
    expect(await count("matches")).toBe(1);
    expect(await count("swipes", sql`swiper_id = ${ME}`)).toBe(1);
  });

  it("forced race: requests blocked on an in-flight swipe+match all return the same match", async () => {
    // Deterministically reproduce the race: another transaction has inserted the
    // swipe + match but not committed. Our statements block on the conflict, and
    // after COMMIT their snapshot can't see those rows, so they must re-run.
    const other = new Client({ connectionString: process.env.TEST_DATABASE_URL });
    await other.connect();
    try {
      await other.query("BEGIN");
      await other.query(
        "INSERT INTO swipes (swiper_id, target_id, direction) VALUES ($1, $2, 'like')",
        [ME, LIKED_ME],
      );
      await other.query("INSERT INTO matches (user_a, user_b) VALUES (least($1::text,$2::text), greatest($1::text,$2::text))", [ME, LIKED_ME]);
      const pending = Promise.all([
        recordSwipe(db(), { targetId: LIKED_ME, direction: "like" }),
        recordSwipe(db(), { targetId: LIKED_ME, direction: "pass" }),
        recordSwipe(db(), { targetId: LIKED_ME, direction: "like" }),
      ]);
      await new Promise((r) => setTimeout(r, 300)); // let them block on the row lock
      await other.query("COMMIT");
      const results = await pending;
      for (const r of results) expect(r).toEqual(results[0]);
      expect(results[0].matched).toBe(true);
    } finally {
      await other.end();
    }
    expect(await count("matches")).toBe(1);
    expect(await count("swipes", sql`swiper_id = ${ME}`)).toBe(1);
  });

  it("concurrent conflicting directions: first write wins, all callers agree", async () => {
    const results = await Promise.all([
      recordSwipe(db(), { targetId: LIKED_ME, direction: "like" }),
      recordSwipe(db(), { targetId: LIKED_ME, direction: "pass" }),
      recordSwipe(db(), { targetId: LIKED_ME, direction: "like" }),
      recordSwipe(db(), { targetId: LIKED_ME, direction: "pass" }),
    ]);
    for (const r of results) expect(r).toEqual(results[0]);
    expect(await count("swipes", sql`swiper_id = ${ME}`)).toBe(1);
    expect(await count("matches")).toBe(results[0].matched ? 1 : 0);
  });

  it("validates input with the standard error shape", async () => {
    const self = await swipe(ME, "like");
    expect(self.status).toBe(400);
    expect(self.json).toEqual({ error: { code: "bad_request", message: expect.any(String) } });

    const unknown = await swipe("u_doesnotexist", "like");
    expect(unknown.status).toBe(404);
    expect(unknown.json.error.code).toBe("not_found");

    const badDir = await call(swipeRoute, "POST", "/api/swipe", { targetId: NEUTRAL, direction: "superlike" });
    expect(badDir.status).toBe(400);
    const badJson = await call(swipeRoute, "POST", "/api/swipe", "{not json");
    expect(badJson.status).toBe(400);
    expect(self.headers.get("cache-control")).toBe("no-store");
    expect(await count("swipes", sql`swiper_id = ${ME}`)).toBe(0);
  });

  it("404 for unknown profile is the same whether or not anyone liked me", async () => {
    // Errors must not differ by the other side's swipe: only existence matters.
    const a = await swipe("u_nope1", "like");
    const b = await swipe("u_nope2", "pass");
    expect(a.text).toBe(b.text);
  });
});

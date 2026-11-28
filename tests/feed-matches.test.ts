import { beforeEach, describe, expect, it } from "vitest";
import * as feedRoute from "@/app/api/feed/route";
import * as matchesRoute from "@/app/api/matches/route";
import * as swipeRoute from "@/app/api/swipe/route";
import { CURRENT_USER_ID as ME } from "@/lib/config";
import { SEED_LIKED_ME, SEED_PASSED_ME, SEED_PROFILES } from "@/lib/seed/data";
import { PUBLIC_PROFILE_KEYS } from "@/lib/services/profile";
import { call, resetDb } from "./helpers";

const swipe = (targetId: string, direction: "like" | "pass") =>
  call(swipeRoute, "POST", "/api/swipe", { targetId, direction });
const feed = (qs = "") => call(feedRoute, "GET", `/api/feed${qs}`);

beforeEach(resetDb);

describe("GET /api/feed", () => {
  it("payload has exactly the public profile keys, nothing like-related", async () => {
    const res = await feed("?limit=20");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(Object.keys(res.json).sort()).toEqual(["hasMore", "profiles"]);
    expect(res.json.profiles).toHaveLength(20);
    for (const p of res.json.profiles) {
      expect(Object.keys(p).sort()).toEqual([...PUBLIC_PROFILE_KEYS].sort());
    }
    for (const p of res.json.profiles) {
      for (const v of Object.values(p)) expect(typeof v === "object" && !Array.isArray(v)).toBe(false);
    }
  });

  it("never includes me, defaults to 10, caps at 20, reports hasMore", async () => {
    const d = await feed();
    expect(d.json.profiles).toHaveLength(10);
    expect(d.json.hasMore).toBe(true);
    expect((await feed("?limit=21")).status).toBe(400);
    expect((await feed("?limit=abc")).status).toBe(400);

    const ids = new Set<string>();
    for (let i = 0; i < 10; i++) (await feed("?limit=20")).json.profiles.forEach((p: { id: string }) => ids.add(p.id));
    expect(ids.has(ME)).toBe(false);
  });

  it("a swiped profile never returns in the feed (like or pass)", async () => {
    const all = SEED_PROFILES.map((p) => p.id);
    const swiped = all.slice(0, all.length - 3);
    for (const [i, id] of swiped.entries()) await swipe(id, i % 2 ? "like" : "pass");

    for (let i = 0; i < 5; i++) {
      const res = await feed("?limit=20");
      const got = res.json.profiles.map((p: { id: string }) => p.id).sort();
      expect(got).toEqual(all.slice(-3).sort());
      expect(res.json.hasMore).toBe(false);
    }
  });

  it("exclude= skips cards the client already holds", async () => {
    const first = await feed("?limit=20");
    const held = first.json.profiles.map((p: { id: string }) => p.id);
    const next = await feed(`?limit=20&exclude=${held.join(",")}`);
    for (const p of next.json.profiles) expect(held).not.toContain(p.id);
    expect(next.json.profiles).toHaveLength(SEED_PROFILES.length - 20);
  });

  it("order does not reveal who liked me (liked-me profiles not front-loaded)", async () => {
    // Over many draws, the average position of liked-me profiles should be ~middle.
    const liked = new Set(SEED_LIKED_ME);
    let sum = 0;
    let n = 0;
    for (let i = 0; i < 40; i++) {
      const ids = (await feed("?limit=20")).json.profiles.map((p: { id: string }) => p.id);
      ids.forEach((id: string, pos: number) => {
        if (liked.has(id)) {
          sum += pos;
          n++;
        }
      });
    }
    // expected mean index for uniform positions in 0..19 is 9.5
    expect(sum / n).toBeGreaterThan(7);
    expect(sum / n).toBeLessThan(12);
  });
});

describe("GET /api/matches", () => {
  it("returns only mutual matches, newest first", async () => {
    expect((await call(matchesRoute, "GET", "/api/matches")).json).toEqual({ matches: [] });

    const neutral = SEED_PROFILES.map((p) => p.id).find(
      (id) => !SEED_LIKED_ME.includes(id) && !SEED_PASSED_ME.includes(id),
    )!;
    await swipe(SEED_LIKED_ME[0], "like"); // mutual
    await swipe(neutral, "like"); // one-way
    await swipe(SEED_PASSED_ME[0], "like"); // they passed
    await swipe(SEED_LIKED_ME[1], "pass"); // they liked, I passed
    await new Promise((r) => setTimeout(r, 15));
    await swipe(SEED_LIKED_ME[2], "like"); // mutual, newer

    const res = await call(matchesRoute, "GET", "/api/matches");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.json.matches.map((m: { profile: { id: string } }) => m.profile.id)).toEqual([
      SEED_LIKED_ME[2],
      SEED_LIKED_ME[0],
    ]);
    for (const m of res.json.matches) {
      expect(Object.keys(m).sort()).toEqual(["matchedAt", "profile"]);
      expect(Object.keys(m.profile).sort()).toEqual([...PUBLIC_PROFILE_KEYS].sort());
    }
  });
});

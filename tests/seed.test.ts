import { describe, expect, it } from "vitest";
import { SEED_LIKED_ME, SEED_PASSED_ME, SEED_PROFILES } from "@/lib/seed/data";

describe("seed data", () => {
  it("has 30+ adults 18-26 with 3-5 interests", () => {
    expect(SEED_PROFILES.length).toBeGreaterThanOrEqual(30);
    for (const p of SEED_PROFILES) {
      expect(p.age).toBeGreaterThanOrEqual(18);
      expect(p.age).toBeLessThanOrEqual(26);
      expect(p.interests.length).toBeGreaterThanOrEqual(3);
      expect(p.interests.length).toBeLessThanOrEqual(5);
    }
  });

  it("~10 liked me, 3-4 passed, disjoint", () => {
    expect(SEED_LIKED_ME).toHaveLength(10);
    expect(SEED_PASSED_ME.length).toBeGreaterThanOrEqual(3);
    expect(SEED_LIKED_ME.filter((id) => SEED_PASSED_ME.includes(id))).toEqual([]);
  });

  it("liked-me profiles are not distinguishable by id format or position", () => {
    const ids = SEED_PROFILES.map((p) => p.id);
    for (const id of ids) expect(id).toMatch(/^u_[0-9a-f]{10}$/);
    // Not the first/last 10 in stored order
    const positions = SEED_LIKED_ME.map((id) => ids.indexOf(id)).sort((a, b) => a - b);
    expect(positions).not.toEqual([...Array(10).keys()]);
    expect(positions).not.toEqual([...Array(10).keys()].map((i) => ids.length - 10 + i));
    // Same field shape for everyone
    const keyset = (o: object) => Object.keys(o).sort().join();
    expect(new Set(SEED_PROFILES.map(keyset)).size).toBe(1);
  });
});

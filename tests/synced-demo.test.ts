import { describe, expect, it } from "vitest";
import {
  createSyncedWindow,
  getSyncedProgress,
  getSyncedRemainingMs,
  getSyncedRemainingSeconds,
  isSyncedWindowActive,
  nextSyncedWindowOnSwipe,
  SYNCED_WINDOW_MS,
} from "@/lib/client/synced-demo";
import type { PublicProfile } from "@/lib/client/types";

function makeProfile(id: string): PublicProfile {
  return {
    id,
    name: `User ${id}`,
    age: 22,
    photoUrl: `https://picsum.photos/seed/${id}/600/800`,
    bio: "Bio",
    city: "Mumbai",
    interests: ["music"],
  };
}

describe("synced-demo 10-second window", () => {
  it("creates an active 10-second window and computes remaining time and progress", () => {
    const profile = makeProfile("u_1");
    const start = 1_000_000;
    const win = createSyncedWindow(profile, start);

    expect(win.expiresAt).toBe(start + SYNCED_WINDOW_MS);
    expect(isSyncedWindowActive(win, start)).toBe(true);
    expect(getSyncedRemainingMs(win, start)).toBe(10_000);
    expect(getSyncedRemainingSeconds(win, start)).toBe(10);
    expect(getSyncedProgress(win, start)).toBe(1);

    expect(getSyncedRemainingMs(win, start + 4_500)).toBe(5_500);
    expect(getSyncedRemainingSeconds(win, start + 4_500)).toBe(6);
    expect(getSyncedProgress(win, start + 5_000)).toBe(0.5);

    expect(isSyncedWindowActive(win, start + 10_000)).toBe(false);
    expect(getSyncedRemainingMs(win, start + 12_000)).toBe(0);
    expect(getSyncedRemainingSeconds(win, start + 10_000)).toBe(0);
    expect(getSyncedProgress(win, start + 10_000)).toBe(0);
  });

  it("opens a window on LIKE and clears it on PASS or subsequent swipe", () => {
    const first = makeProfile("u_1");
    const second = makeProfile("u_2");

    const liked = nextSyncedWindowOnSwipe("like", first, 1000);
    expect(liked?.profile.id).toBe("u_1");
    expect(liked?.expiresAt).toBe(11_000);

    const passed = nextSyncedWindowOnSwipe("pass", second, 2000);
    expect(passed).toBeNull();

    const reliked = nextSyncedWindowOnSwipe("like", second, 3000);
    expect(reliked?.profile.id).toBe("u_2");
    expect(reliked?.expiresAt).toBe(13_000);
  });

  it("handles null windows safely", () => {
    expect(isSyncedWindowActive(null, 5000)).toBe(false);
    expect(getSyncedRemainingMs(null, 5000)).toBe(0);
    expect(getSyncedRemainingSeconds(null, 5000)).toBe(0);
    expect(getSyncedProgress(null, 5000)).toBe(0);
  });
});
